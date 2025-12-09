import { NextApiRequest, NextApiResponse } from "next";
import { IncomingForm } from "formidable";
import { promises as fs } from "fs";
import Papa from "papaparse";
import { authenticateApiRequest, requireAccess } from "@/lib/server/auth";

// Disable body parsing for file uploads
export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const authContext = await authenticateApiRequest(req, ["ADMIN", "OWNER", "ANALYST"]);
  await requireAccess(authContext, "column_mapping", "read", {
    fallbackRoles: ["ADMIN", "OWNER", "ANALYST"],
  });

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const form = new IncomingForm();
    const [fields, files] = await form.parse(req);

    const file = Array.isArray(files.file) ? files.file[0] : files.file;
    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const csvContent = await fs.readFile(file.filepath, "utf8");
    const parseResult = Papa.parse(csvContent, { header: true });

    if (parseResult.errors.length > 0) {
      console.error("CSV parsing errors:", parseResult.errors);
      return res
        .status(400)
        .json({ error: "Error parsing CSV", details: parseResult.errors });
    }

    const headers = parseResult.meta.fields || [];
    // Take a small sample for preview
    const sampleData = parseResult.data.slice(0, 5);

    return res.status(200).json({
      headers,
      sampleData,
    });
  } catch (error) {
    console.error("Error processing CSV preview:", error);
    return res.status(500).json({ error: "Failed to process CSV preview" });
  }
}
