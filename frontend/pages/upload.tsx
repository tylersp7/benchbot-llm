import { useState } from "react";

export default function UploadPage() {
  const [file, setFile] = useState(null);
  const [summary, setSummary] = useState("");

  const handleUpload = async () => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", "Demo Client");
    formData.append("vertical", "ecommerce");

    const res = await fetch("http://localhost:8000/generate-report/", {
      method: "POST",
      body: formData
    });

    const data = await res.json();
    setSummary(data.summary);
  };

  return (
    <div className="p-4">
      <h1 className="text-xl mb-2">Upload Report CSV</h1>
      <input type="file" onChange={(e) => setFile(e.target.files[0])} />
      <button className="mt-2 bg-blue-500 text-white px-4 py-2" onClick={handleUpload}>
        Generate Summary
      </button>
      {summary && (
        <div className="mt-4 p-4 bg-gray-100 rounded">
          <h2 className="text-lg font-bold">Summary:</h2>
          <p>{summary}</p>
        </div>
      )}
    </div>
  );
}
