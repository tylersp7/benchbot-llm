import fs from "fs";
import path from "path";

describe("RLS migration casts", () => {
  it("uses auth.uid()::text casts for memberships to avoid text/uuid operator errors", () => {
    const file = path.join(
      __dirname,
      "../../../postgres/migrations/035_enable_rls_security.sql"
    );
    const sql = fs.readFileSync(file, "utf8");
    expect(sql).toContain("m.user_id = (SELECT auth.uid())::text");
    expect(sql).toContain(
      "user_onboarding_answers.user_id = (SELECT auth.uid())::text"
    );
  });
});
