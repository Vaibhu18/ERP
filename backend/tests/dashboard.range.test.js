import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveRange } from "../src/services/dashboard.service.js";
import { istMonthString, istTodayString } from "../src/utils/date.js";
import { pastOrTodayDateSchema } from "../src/validations/common.validation.js";

describe("resolveRange", () => {
    it("derives the equal-length period immediately before the range", () => {
        const range = resolveRange({ startDate: "2026-09-01", endDate: "2026-09-30" });
        assert.equal(range.days, 30);
        assert.equal(range.previous.startDate, "2026-08-02");
        assert.equal(range.previous.endDate, "2026-08-31");
    });

    it("treats a single day as a one-day range with the day before as previous", () => {
        const range = resolveRange({ startDate: "2026-10-01", endDate: "2026-10-01" });
        assert.equal(range.days, 1);
        assert.equal(range.previous.startDate, "2026-09-30");
        assert.equal(range.previous.endDate, "2026-09-30");
    });

    it("covers the whole end day, since documents are stored at UTC midnight", () => {
        const range = resolveRange({ startDate: "2026-09-01", endDate: "2026-09-30" });
        assert.equal(range.start.toISOString(), "2026-09-01T00:00:00.000Z");
        assert.equal(range.end.toISOString(), "2026-09-30T23:59:59.999Z");
    });

    it("defaults to this month so far in India", () => {
        const range = resolveRange({});
        assert.equal(range.endDate, istTodayString());
        assert.equal(range.startDate, `${istMonthString()}-01`);
    });

    it("rejects impossible dates, reversed ranges and ranges over a year", () => {
        const code = (input) => {
            try {
                resolveRange(input);
                return null;
            } catch (error) {
                return error.code;
            }
        };
        assert.equal(code({ startDate: "2026-02-30", endDate: "2026-03-01" }), "INVALID_DATE");
        assert.equal(code({ startDate: "01-09-2026", endDate: "2026-09-30" }), "INVALID_DATE");
        assert.equal(code({ startDate: "2026-10-02", endDate: "2026-10-01" }), "INVALID_DATE_RANGE");
        assert.equal(code({ startDate: "2024-01-01", endDate: "2026-01-01" }), "RANGE_TOO_LARGE");
    });
});

describe("India date helpers", () => {
    it("formats today and the month in YYYY-MM-DD / YYYY-MM", () => {
        assert.match(istTodayString(), /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(istMonthString(), istTodayString().slice(0, 7));
    });

    it("accepts today in India as a valid, non-future entry date", () => {
        const schema = pastOrTodayDateSchema("Date");
        assert.equal(schema.safeParse(istTodayString()).success, true);
        assert.equal(schema.safeParse("2099-01-01").success, false);
    });
});
