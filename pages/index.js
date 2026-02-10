import { useState, useEffect } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { supabase } from "../lib/supabse";

export default function Home() {
  const [results, setResults] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);

  const normalizeHeaders = (headers) => {
    const headerMap = {};
    headers.forEach((header) => {
      const lower = header?.toLowerCase().trim() || "";
      if (
        lower.includes("name") &&
        !lower.includes("course") &&
        !lower.includes("contact")
      ) {
        headerMap[header] = "name";
      } else if (lower.includes("phone") || lower.includes("contact")) {
        headerMap[header] = "phone";
      }
    });
    return headerMap;
  };

  const mapRowData = (row, headerMap) => {
    const mapped = {};
    const originalHeaders = Object.keys(row);

    originalHeaders.forEach((origHeader) => {
      const normalizedKey = headerMap[origHeader];
      if (normalizedKey) {
        mapped[normalizedKey] = row[origHeader]?.toString().trim() || "";
      }
    });

    return {
      name: mapped.name || "",
      phone: mapped.phone || "",
    };
  };

  const filterEmptyRows = (rows) => {
    return rows.filter((row) => row.name && row.name.trim() !== "");
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setUploadProgress(0);
    setMessage("");
    setMessageType("");

    try {
      setUploadProgress(20);
      let rows = [];

      if (file.name.endsWith(".csv")) {
        const text = await file.text();
        const parsed = Papa.parse(text, { header: true });
        if (parsed.errors.length > 0) {
          throw new Error("CSV parsing failed: " + parsed.errors[0].message);
        }
        rows = parsed.data;
      } else if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf);
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(firstSheet);
      } else {
        throw new Error("Unsupported file format. Please use CSV or XLSX.");
      }

      setUploadProgress(40);

      if (!rows || rows.length === 0) {
        throw new Error("File is empty or contains no data.");
      }

      const headers = Object.keys(rows[0] || {});
      const headerMap = normalizeHeaders(headers);

      if (!Object.values(headerMap).includes("name")) {
        throw new Error(
          'Could not find a "name" column in the file. Please check your headers.'
        );
      }

      const mappedRows = rows.map((row) => mapRowData(row, headerMap));
      const cleanRows = filterEmptyRows(mappedRows);

      setUploadProgress(60);

      if (cleanRows.length === 0) {
        throw new Error("No valid rows found after processing.");
      }

      const { data, error } = await supabase
        .from("students")
        .insert(cleanRows)
        .select();

      setUploadProgress(80);

      if (error) {
        console.error("Supabase error details:", error);
        throw new Error(`Supabase insert failed: ${error.message || error}`);
      }

      const { data: allData, error: fetchError } = await supabase
        .from("students")
        .select("*")
        .order("id", { ascending: false })
        .limit(20);

      if (fetchError) {
        console.error("Supabase fetch error:", fetchError);
        throw new Error(`Failed to fetch results: ${fetchError.message || fetchError}`);
      }

      setUploadProgress(100);
      setResults(allData || []);
      setMessage(
        `Successfully uploaded ${cleanRows.length} student(s)`,
        "success"
      );
      setMessageType("success");
      e.target.value = "";
      setTimeout(() => setUploadProgress(0), 1000);
    } catch (error) {
      console.error("Upload error:", error);
      setMessage(`${error.message}`, "error");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  const search = async () => {
    if (!query.trim()) {
      setMessage("Enter a student name or phone number to search", "info");
      setMessageType("info");
      return;
    }

    setLoading(true);
    setMessage("");
    setMessageType("");

    try {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .or(`name.ilike.%${query}%,phone.ilike.%${query}%`);

      if (error) {
        throw new Error("Search failed: " + error.message);
      }

      setResults(data || []);
      if (!data || data.length === 0) {
        setMessage(`No students found matching "${query}"`, "info");
        setMessageType("info");
      } else {
        setMessage(`Found ${data.length} result${data.length !== 1 ? 's' : ''}`, "success");
        setMessageType("success");
      }
    } catch (error) {
      console.error("Search error:", error);
      setMessage(`${error.message}`, "error");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  const loadAllStudents = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .order("id", { ascending: false })
        .limit(20);

      if (error) throw new Error(error.message);
      setResults(data || []);
      setQuery("");
      setMessage("");
    } catch (error) {
      setMessage(`${error.message}`, "error");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllStudents();
  }, []);

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !loading) {
      search();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:px-6 sm:py-12">

        {/* Header */}
        <header className="text-center mb-12">
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-50 mb-2">Student Database</h1>
          <p className="text-slate-400">Manage and search student records</p>
        </header>

        {/* Messages */}
        {message && (
          <div
            className={`mb-8 p-4 rounded-lg border text-center text-sm font-medium ${
              messageType === "success"
                ? "bg-slate-900/50 border-slate-700 text-slate-200"
                : messageType === "error"
                ? "bg-slate-900/50 border-slate-700 text-slate-200"
                : "bg-slate-900/50 border-slate-700 text-slate-200"
            }`}
          >
            {message}
          </div>
        )}

        {/* Upload Section */}
        <section className="mb-8 bg-slate-900 border border-slate-800 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-slate-50 mb-4">Upload Students</h2>

          {uploadProgress > 0 && uploadProgress < 100 && (
            <div className="mb-6">
              <div className="flex justify-between text-xs text-slate-400 mb-2">
                <span>Processing...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-slate-800 rounded h-2 overflow-hidden">
                <div
                  className="h-full bg-indigo-500"
                  style={{ width: `${uploadProgress}%` }}
                ></div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center border-2 border-dashed border-slate-700 rounded-lg p-8 text-center">
            <input
              id="fileInput"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleUpload}
              disabled={loading}
              className="hidden"
            />
            <label htmlFor="fileInput" className="cursor-pointer w-full">
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-300">
                  Click to upload or drag and drop
                </p>
                <p className="text-xs text-slate-500">
                  CSV or XLSX • Columns: name, phone
                </p>
              </div>
            </label>
          </div>
        </section>

        {/* Search Section */}
        <section className="mb-8 bg-slate-900 border border-slate-800 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-slate-50 mb-4">Search Students</h2>

          <div className="flex gap-3 flex-col sm:flex-row">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Search by name or phone..."
              disabled={loading}
              className="flex-1 bg-slate-800 border border-slate-700 rounded px-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 placeholder-slate-500 text-slate-100 disabled:opacity-50"
            />
            <button
              onClick={search}
              disabled={loading}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded transition-colors disabled:opacity-50"
            >
              {loading ? "Searching..." : "Search"}
            </button>
          </div>
        </section>

        {/* Stats Card */}
        <div className="mb-8 bg-slate-900 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Total Records</p>
              <p className="text-2xl font-bold text-slate-50">{results.length}</p>
            </div>
            <button
              onClick={loadAllStudents}
              disabled={loading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded transition-colors disabled:opacity-50"
            >
              Load All
            </button>
          </div>
        </div>

        {/* Results Table */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          
          <div className="px-6 py-4 border-b border-slate-800">
            <h2 className="text-lg font-semibold text-slate-50">
              {query ? `Results for "${query}"` : "All Students"}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-800/50 border-b border-slate-800">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">ID</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {results.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="px-6 py-12 text-center text-slate-500">
                      No records found. Upload a file or search for a student.
                    </td>
                  </tr>
                ) : (
                  results.map((student) => (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-6 py-3 text-sm text-slate-400">#{student.id}</td>
                      <td className="px-6 py-3 text-sm font-medium text-slate-100">{student.name}</td>
                      <td className="px-6 py-3 text-sm text-slate-400">
                        {student.phone || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Info */}
          {results.length > 0 && (
            <div className="bg-gradient-to-r from-gray-800 to-gray-900 px-8 py-4 border-t-2 border-gray-700 text-center">
              <p className="text-sm text-gray-400">
                Showing <span className="font-bold text-cyan-400">{results.length}</span> record{results.length !== 1 ? 's' : ''}
              </p>
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
