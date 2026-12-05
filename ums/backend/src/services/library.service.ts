import { Book, BookLoan, User } from "../models";
import { getPolicy } from "../config/policy";
import { bad, conflict, notFound } from "../utils/errors";
import { notify } from "./notify";

export function calcFine(
  due: Date,
  returned: Date,
  perDay: number,
  max: number,
) {
  const days = Math.max(0, Math.ceil((+returned - +due) / 864e5));
  return Math.min(max, days * perDay);
}
export async function issue(bookId: string, userId: string) {
  const policy = await getPolicy();
  const user: any = await User.findById(userId);
  if (!user || !user.active) throw notFound("Borrower not found");
  const limit =
    user.role === "student"
      ? policy.library.maxBooksStudent
      : policy.library.maxBooksStaff;
  const active = await BookLoan.countDocuments({
    user: userId,
    status: "issued",
  });
  if (active >= limit) throw bad(`Borrowing limit reached (${limit})`);
  const unpaid: any[] = await BookLoan.find({
    user: userId,
    fine: { $gt: 0 },
    finePaid: false,
  }).lean();
  if (unpaid.length) throw bad("Outstanding library fines must be paid first");
  if (await BookLoan.exists({ user: userId, book: bookId, status: "issued" }))
    throw conflict("This user already has a copy of this book");
  const bk: any = await Book.findById(bookId);
  if (!bk) throw notFound("Book not found");
  // reserved copies: if others are waiting, only the first 'ready' reservation holder may borrow the last copies
  const ready = (bk.reservations || []).filter(
    (r: any) => r.status === "ready",
  );
  if (
    ready.length &&
    !ready.some((r: any) => String(r.user) === userId) &&
    bk.available <= ready.length
  )
    throw conflict("Remaining copies are reserved for other members");
  const upd = await Book.findOneAndUpdate(
    { _id: bookId, available: { $gt: 0 } },
    { $inc: { available: -1 } },
    { returnDocument: "after" },
  );
  if (!upd) throw conflict("No copies available. You can reserve this book.");
  await Book.updateOne(
    {
      _id: bookId,
      "reservations.user": userId,
      "reservations.status": { $in: ["ready", "waiting"] },
    },
    { $set: { "reservations.$.status": "fulfilled" } },
  );
  const loan = await BookLoan.create({
    book: bookId,
    user: userId,
    dueDate: new Date(Date.now() + policy.library.loanDays * 864e5),
  });
  await notify([userId], {
    title: "Book issued",
    body: `"${bk.title}" is due ${loan.dueDate.toDateString()}.`,
    kind: "library",
  });
  return loan;
}
export async function returnBook(loanId: string) {
  const policy = await getPolicy();
  const loan: any = await BookLoan.findById(loanId);
  if (!loan) throw notFound("Loan not found");
  if (loan.status !== "issued") throw bad("Book already returned");
  const now = new Date();
  loan.returnedAt = now;
  loan.status = "returned";
  loan.fine = calcFine(
    loan.dueDate,
    now,
    policy.library.finePerDay,
    policy.library.maxFine,
  );
  loan.finePaid = loan.fine === 0;
  await loan.save();
  const bk: any = await Book.findByIdAndUpdate(
    loan.book,
    { $inc: { available: 1 } },
    { returnDocument: "after" },
  );
  const next = bk?.reservations?.find((r: any) => r.status === "waiting");
  if (next) {
    next.status = "ready";
    await bk.save();
    await notify([next.user], {
      title: "Reserved book available",
      body: `"${bk.title}" is ready for pickup.`,
      kind: "library",
    });
  }
  return loan;
}
export async function renew(loanId: string, userId?: string) {
  const policy = await getPolicy();
  const loan: any = await BookLoan.findById(loanId);
  if (!loan || loan.status !== "issued")
    throw notFound("Active loan not found");
  if (userId && String(loan.user) !== userId)
    throw notFound("Active loan not found");
  if (loan.dueDate < new Date()) throw bad("Overdue books cannot be renewed");
  if (loan.renewals >= 2) throw bad("Maximum renewals reached");
  const bk: any = await Book.findById(loan.book);
  if (
    bk?.reservations?.some((r: any) => ["waiting", "ready"].includes(r.status))
  )
    throw conflict("Another member has reserved this book");
  loan.renewals++;
  loan.dueDate = new Date(+loan.dueDate + policy.library.loanDays * 864e5);
  await loan.save();
  return loan;
}
export async function reserve(bookId: string, userId: string) {
  const bk: any = await Book.findById(bookId);
  if (!bk) throw notFound("Book not found");
  if (bk.available > 0) throw bad("Copies are available; borrow it instead");
  if (
    bk.reservations.some(
      (r: any) =>
        String(r.user) === userId && ["waiting", "ready"].includes(r.status),
    )
  )
    throw conflict("Already reserved");
  bk.reservations.push({ user: userId });
  await bk.save();
  return bk;
}
export async function payFine(loanId: string) {
  const loan: any = await BookLoan.findById(loanId);
  if (!loan) throw notFound("Loan not found");
  if (!loan.fine || loan.finePaid) throw bad("No unpaid fine on this loan");
  loan.finePaid = true;
  await loan.save();
  return loan;
}
/** Current fine accruing for overdue (not yet returned) loans. */
export async function overdueList() {
  const policy = await getPolicy();
  const loans: any[] = await BookLoan.find({
    status: "issued",
    dueDate: { $lt: new Date() },
  })
    .populate("book", "title isbn")
    .populate("user", "name email role")
    .lean();
  return loans.map((l) => ({
    ...l,
    accruedFine: calcFine(
      l.dueDate,
      new Date(),
      policy.library.finePerDay,
      policy.library.maxFine,
    ),
    daysOverdue: Math.ceil((Date.now() - +l.dueDate) / 864e5),
  }));
}
