import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  Badge,
  Empty,
  ErrorState,
  Modal,
  Pager,
  StatCard,
  ToastProvider,
  useToast,
  Confirm,
} from "../ui";

describe("ui components", () => {
  test("Badge humanizes and exposes text", () => {
    render(<Badge value="under_review" />);
    expect(screen.getByText("Under Review")).toBeInTheDocument();
  });
  test("StatCard formats numbers", () => {
    render(<StatCard label="Students" value={12345} />);
    expect(screen.getByText("Students")).toBeInTheDocument();
    expect(screen.getByText(/12,345|12.345/)).toBeInTheDocument();
  });
  test("Empty and Error states render, retry fires", () => {
    const retry = vi.fn();
    render(
      <>
        <Empty title="Nothing" />
        <ErrorState message="Boom" retry={retry} />
      </>,
    );
    expect(screen.getByText("Nothing")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Try again"));
    expect(retry).toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
  });
  test("Pager disables edges and navigates", () => {
    const on = vi.fn();
    render(<Pager page={1} pages={3} total={45} onPage={on} />);
    expect(screen.getByLabelText("Previous page")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Next page"));
    expect(on).toHaveBeenCalledWith(2);
    expect(screen.getByText("45 records")).toBeInTheDocument();
  });
  test("Modal is accessible and closes on Escape", () => {
    const close = vi.fn();
    render(
      <Modal open onClose={close} title="Edit thing">
        <p>body</p>
      </Modal>,
    );
    expect(
      screen.getByRole("dialog", { name: "Edit thing" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).toHaveBeenCalled();
  });
  test("Modal renders nothing when closed", () => {
    render(
      <Modal open={false} onClose={() => {}} title="x">
        <p>hidden</p>
      </Modal>,
    );
    expect(screen.queryByText("hidden")).toBeNull();
  });
  test("Confirm calls onConfirm", async () => {
    const ok = vi.fn();
    render(
      <Confirm
        open
        title="Delete"
        message="Sure?"
        onConfirm={ok}
        onClose={() => {}}
      />,
    );
    fireEvent.click(screen.getByText("Confirm"));
    expect(ok).toHaveBeenCalled();
  });
  test("toasts appear via provider", () => {
    const T = () => {
      const { toast } = useToast();
      return <button onClick={() => toast("success", "Saved!")}>go</button>;
    };
    render(
      <ToastProvider>
        <T />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("go"));
    expect(screen.getByText("Saved!")).toBeInTheDocument();
  });
});
