#!/usr/bin/env node
// Prints two strong random secrets to paste into your .env. Nothing is written to disk.
const c = require("crypto");
console.log("JWT_ACCESS_SECRET=" + c.randomBytes(48).toString("hex"));
console.log("JWT_REFRESH_SECRET=" + c.randomBytes(48).toString("hex"));
