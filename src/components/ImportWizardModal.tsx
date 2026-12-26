"use client";

import { HelpTip } from "./HelpTip";

import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Sparkles,
  Upload,
  X,
} from "lucide-react";

import { copyTextToClipboard } from "@/lib/clipboard";
import type { CustomFieldDTO, GroupDTO, StatusDTO } from "@/types/tracker";

type DomainPreset = "programming" | "english" | "reading" | "general";

function detectDomainPreset(
  workspaceName: string,
  listName: string
): DomainPreset {
  const combined = `${workspaceName} ${listName}`.toLowerCase();
  if (
    /lập trình|lap trinh|code|c#|unity|dev|js|python|sql|backend|frontend/.test(
      combined
    )
  ) {
    return "programming";
  }
  if (
    /tiếng anh|tieng anh|english|ielts|toeic|từ vựng|ngữ pháp|grammar|vocab/.test(
      combined
    )
  ) {
    return "english";
  }
  if (/đọc sách|doc sach|book|sách|reading/.test(combined)) {
    return "reading";
  }
  return "general";
}

const PRESET_LABELS: Record<DomainPreset, string> = {
  programming: "Lập trình / Kỹ thuật",
  english: "Tiếng Anh / Ngoại ngữ",
  reading: "Đọc sách / Tài liệu",
  general: "Tổng quát / Công việc",
};

function formatCustomFieldRule(cf: CustomFieldDTO): string {
  const reqTag = cf.isRequired ? " [BẮT BUỘC]" : "";
  switch (cf.type) {
    case "number":
      return `  + ${cf.name}${reqTag}: chỉ ghi số (vd: 10, 9.5), không kèm chữ/đơn vị (hoặc để trống).`;
    case "date":
      return `  + ${cf.name}${reqTag}: đúng định dạng YYYY-MM-DD (hoặc để trống).`;
    case "checkbox":
      return `  + ${cf.name}${reqTag}: chỉ ghi true hoặc false (hoặc để trống).`;
    case "url":
      return `  + ${cf.name}${reqTag}: URL hợp lệ bắt đầu bằng http:// hoặc https:// (hoặc để trống).`;
    case "select":
      return cf.options.length > 0
        ? `  + ${cf.name}${reqTag}: chọn đúng 1 giá trị trong [${cf.options
            .map((o) => o.label)
            .join(" | ")}] (hoặc để trống).`
        : `  + ${cf.name}${reqTag}: 1 giá trị ngắn gọn trên 1 dòng (hoặc để trống).`;
    case "multi_select":
      return cf.options.length > 0
        ? `  + ${cf.name}${reqTag}: chọn từ [${cf.options
            .map((o) => o.label)
            .join(" | ")}], phân tách bằng dấu phẩy (hoặc để trống).`
        : `  + ${cf.name}${reqTag}: văn bản ngắn trên 1 dòng (hoặc để trống).`;
    default:
      return `  + ${cf.name}${reqTag}: văn bản ngắn trên 1 dòng (hoặc để trống).`;
  }
}

function sampleValueForCustomField(cf: CustomFieldDTO): string {
  switch (cf.type) {
    case "number":
      return "1";
    case "date":
      return "2026-12-22";
    case "checkbox":
      return "false";
    case "url":
      return "https://example.com";
    case "select":
    case "multi_select":
      return cf.options[0]?.label || "";
    default:
      return "";
  }
}

function buildDomainTemplate(params: {
  preset: DomainPreset;
  workspaceName: string;
  listName: string;
  groups: GroupDTO[];
  statuses: StatusDTO[];
  customFields: CustomFieldDTO[];
}) {
  const statusList =
    params.statuses.length > 0
      ? params.statuses.map((s) => s.name).join(" | ")
      : "Chưa học | Đang học | Ôn tập | Hoàn thành | Tạm dừng";
  const defaultStatusName =
    params.statuses.find((s) => s.isDefault)?.name ||
    params.statuses[0]?.name ||
    "Chưa học";
  const groupList =
    params.groups.length > 0
      ? params.groups.map((g) => g.name).join(", ")
      : null;
  const cfNames = params.customFields.map((cf) => cf.name);

  const baseHeaders = [
    "STT",
    "Giai đoạn",
    "Nội dung học",
    "Kiến thức cần nắm",
    "Bài tập thực hành",
    "Mức độ thành thạo",
    "Trạng thái",
    "Ghi chú",
    "Ngày ôn tiếp theo",
  ];

  let domainExtraCol = "";
  let domainRules = "";
  let sampleRows: string[][] = [];

  if (params.preset === "programming") {
    domainExtraCol = cfNames.length === 0 ? "Link code" : "";
    domainRules = `- Giai đoạn: chương/module lập trình${groupList ? ` (ưu tiên dùng đúng tên nhóm hiện có nếu phù hợp: ${groupList})` : " (vd: C# Cơ bản, OOP, LINQ)"}
- Nội dung học: tên khái niệm / kỹ thuật (BẮT BUỘC, mỗi dòng 1 chủ đề cụ thể)
- Kiến thức cần nắm: cú pháp, cơ chế hoạt động, lỗi dễ gặp
- Bài tập thực hành: đề bài code cụ thể, có thể kiểm chứng (vd: viết hàm SumTo, thiết kế class)
- Ghi chú: lưu ý kỹ thuật hoặc link tham khảo`;
    sampleRows = [
      [
        "1",
        params.groups[0]?.name || "C# Cơ bản",
        "Biến & Kiểu dữ liệu",
        "int, double, string, bool, ép kiểu Parse/TryParse",
        "Viết chương trình nhập xuất thông tin sinh viên",
        "2",
        params.statuses[1]?.name || "Đang học",
        "Dùng TryParse tránh lỗi runtime",
        "2026-12-21",
        "https://github.com/example/vars",
      ],
      [
        "2",
        params.groups[0]?.name || "C# Cơ bản",
        "Vòng lặp for & while",
        "for, while, do-while, break, continue",
        "In bảng cửu chương và tính tổng số chẵn",
        "1",
        params.statuses[0]?.name || "Chưa học",
        "Luyện thêm vòng lặp lồng nhau",
        "2026-12-22",
        "",
      ],
    ];
  } else if (params.preset === "english") {
    domainExtraCol = cfNames.length === 0 ? "Ví dụ câu / IPA" : "";
    domainRules = `- Giai đoạn: kỹ năng / chuyên đề${groupList ? ` (ưu tiên dùng đúng tên nhóm hiện có nếu phù hợp: ${groupList})` : " (vd: Ngữ pháp, Từ vựng, Nghe - Nói)"}
- Nội dung học: tên chủ điểm ngữ pháp hoặc bộ từ vựng (BẮT BUỘC, mỗi dòng 1 đơn vị rõ ràng)
- Kiến thức cần nắm: công thức, cách dùng, dấu hiệu nhận biết hoặc nghĩa/từ loại
- Bài tập thực hành: viết câu ví dụ, bài tập chia thì, đặt hội thoại ngắn
- Ghi chú: bẫy thường gặp hoặc nguồn luyện nghe`;
    sampleRows = [
      [
        "1",
        params.groups[0]?.name || "Ngữ pháp",
        "Thì Hiện tại hoàn thành (Present Perfect)",
        "S + have/has + V3; dùng với since, for, already, yet",
        "Viết 10 câu kể về trải nghiệm bản thân không nhìn công thức",
        "2",
        params.statuses[1]?.name || "Đang học",
        "Hay nhầm với Quá khứ đơn khi có mốc thời gian cụ thể",
        "2026-12-21",
        "I have learned C# for 2 months.",
      ],
      [
        "2",
        params.groups[0]?.name || "Từ vựng",
        "20 từ vựng chủ đề Công nghệ",
        "implement, deploy, refactor, scalability, latency",
        "Đặt 5 câu mô tả dự án cá nhân bằng các từ vừa học",
        "1",
        params.statuses[0]?.name || "Chưa học",
        "Ôn lại phát âm trọng âm",
        "2026-12-22",
        "/ˈɪmplɪment/",
      ],
    ];
  } else if (params.preset === "reading") {
    domainExtraCol = cfNames.length === 0 ? "Số trang" : "";
    domainRules = `- Giai đoạn: tên sách hoặc phần/chương${groupList ? ` (ưu tiên dùng đúng tên nhóm hiện có nếu phù hợp: ${groupList})` : " (vd: Clean Code - Chương 1)"}
- Nội dung học: tên chương hoặc tư tưởng cốt lõi (BẮT BUỘC)
- Kiến thức cần nắm: tóm tắt các ý chính quan trọng nhất
- Bài tập thực hành: hành động áp dụng thực tế sau khi đọc
- Ghi chú: trích dẫn hay hoặc liên hệ công việc`;
    sampleRows = [
      [
        "1",
        params.groups[0]?.name || "Clean Code",
        "Chương 2: Meaningful Names",
        "Đặt tên rõ ý định, tránh viết tắt tối nghĩa, nhất quán thuật ngữ",
        "Refactor lại tên biến/hàm trong 1 file code cũ",
        "2",
        params.statuses[1]?.name || "Đang học",
        "Tên hàm nên bắt đầu bằng động từ",
        "2026-12-23",
        "Trang 17-30",
      ],
    ];
  } else {
    domainRules = `- Giai đoạn: nhóm hoặc hạng mục công việc${groupList ? ` (ưu tiên dùng đúng tên nhóm hiện có nếu phù hợp: ${groupList})` : ""}
- Nội dung học: tên task / đầu việc cụ thể (BẮT BUỘC)
- Kiến thức cần nắm: mô tả yêu cầu hoặc thông tin cần nhớ
- Bài tập thực hành: các bước thực hiện / đầu ra mong muốn
- Ghi chú: lưu ý bổ sung hoặc đường dẫn liên quan`;
    sampleRows = [
      [
        "1",
        params.groups[0]?.name || "Tổng quát",
        "Lập kế hoạch tuần mới",
        "Xác định 3 mục tiêu trọng tâm trong tuần",
        "Chia nhỏ thành từng đầu việc theo ngày",
        "1",
        params.statuses[0]?.name || "Chưa học",
        "Ưu tiên việc quan trọng vào buổi sáng",
        "2026-12-21",
      ],
    ];
  }

  const allHeaders = [
    ...baseHeaders,
    ...cfNames,
    ...(domainExtraCol ? [domainExtraCol] : []),
  ];

  const normalizedRows = sampleRows.map((row) => {
    const base = row.slice(0, baseHeaders.length);
    const cfSample = params.customFields.map(sampleValueForCustomField);
    const extra = domainExtraCol ? [row[baseHeaders.length] || ""] : [];
    return [...base, ...cfSample, ...extra];
  });

  const sampleTsv = [
    allHeaders.join("\t"),
    ...normalizedRows.map((r) => r.join("\t")),
  ].join("\n");

  const escapeCsv = (val: string) =>
    /[",\r\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  const sampleCsv = [
    allHeaders.map(escapeCsv).join(","),
    ...normalizedRows.map((r) => r.map(escapeCsv).join(",")),
  ].join("\r\n");

  const customFieldSection =
    params.customFields.length > 0
      ? `- Các cột tùy chỉnh (Custom Fields) sẵn có của List này:\n${params.customFields
          .map(formatCustomFieldRule)
          .join("\n")}`
      : domainExtraCol
        ? `- ${domainExtraCol}: thông tin bổ sung đặc thù (${
            params.preset === "programming"
              ? "link repo/code/tài liệu tham khảo nếu có, hoặc để trống"
              : params.preset === "english"
                ? "1 câu ví dụ tiếng Anh hoặc phiên âm IPA (vd: /ˈɪmplɪment/), hoặc để trống"
                : "số trang hoặc chương tham chiếu (vd: Trang 17-30), hoặc để trống"
          }).`
        : "";

  const prompt = `Bạn là trợ lý chuẩn hóa dữ liệu cho ứng dụng học tập & quản lý tiến độ TaskTracker.
Nhiệm vụ: Tạo hoặc chuyển đổi dữ liệu đầu vào thành bảng TSV (Tab-Separated Values) hợp lệ để import trực tiếp vào List "${params.listName}" (Workspace "${params.workspaceName}", loại: ${PRESET_LABELS[params.preset]}).

Mỗi dòng dữ liệu sẽ trở thành 1 task / đơn vị học tập độc lập trong TaskTracker:
- Nếu tôi dán ghi chú, đề cương, bảng copy hoặc tài liệu thô: hãy trích xuất, tách nhỏ hợp lý và giữ nguyên đầy đủ dữ liệu gốc (không tự bịa tiến độ/trạng thái nếu dữ liệu gốc đã ghi rõ).
- Nếu tôi chỉ nêu chủ đề hoặc yêu cầu lập lộ trình: hãy tự thiết kế danh sách task bài bản, sắp xếp từ cơ bản đến nâng cao.

=== 1. ĐỊNH DẠNG ĐẦU RA BẮT BUỘC (TUÂN THỦ TUYỆT ĐỐI) ===
- Trả về DUY NHẤT 1 code block \`\`\`tsv ... \`\`\` để tôi bấm Copy giữ nguyên ký tự Tab (\\t). KHÔNG viết lời chào, giải thích hay ghi chú nào bên ngoài code block.
- Phân tách cột bằng ký tự Tab thật (\\t). TUYỆT ĐỐI KHÔNG dùng bảng Markdown (|...|), KHÔNG căn lề bằng khoảng trắng (space).
- Dòng 1 BẮT BUỘC giữ nguyên chính xác ${allHeaders.length} tiêu đề cột sau (đúng thứ tự, đúng chính tả):
${allHeaders.join("\t")}
- Mọi dòng dữ liệu PHẢI có đủ đúng ${allHeaders.length} cột (ô nào trống vẫn giữ ký tự Tab để để trống, không cắt bớt Tab ở cuối dòng).
- Mỗi task nằm trên đúng 1 dòng duy nhất: KHÔNG xuống dòng bên trong ô (nếu có nhiều ý hãy nối bằng "; "), KHÔNG đặt ký tự Tab bên trong nội dung ô, tránh dấu ngoặc kép ".

=== 2. QUY TẮC TỪNG CỘT ===
- STT: số thứ tự nguyên tăng dần (1, 2, 3...).
${domainRules}
  + LƯU Ý "Nội dung học": đây là khóa chống trùng lặp khi import — tên mỗi dòng PHẢI khác nhau, cụ thể và súc tích (không đặt chung chung kiểu "Bài 1", "Phần tiếp theo").
- Mức độ thành thạo: CHỈ ghi 1 chữ số nguyên từ 0 đến 4 (không kèm chữ giải thích):
  + 0 = Chưa học (mặc định cho lộ trình mới hoặc mục chưa có tiến độ)
  + 1 = Hiểu lý thuyết
  + 2 = Cần xem mẫu / gợi ý
  + 3 = Tự làm độc lập
  + 4 = Thành thạo, áp dụng & giải thích được
- Trạng thái: dùng ĐÚNG 1 trong các giá trị của Workspace này: ${statusList} (mặc định nếu chưa rõ: "${defaultStatusName}").
- Ngày ôn tiếp theo: đúng định dạng YYYY-MM-DD (vd: 2026-12-25) nếu đã có trong dữ liệu gốc hoặc được yêu cầu; nếu chưa có thì ĐỂ TRỐNG (không ghi "Hôm nay", "N/A", "Chưa có").
${customFieldSection ? `${customFieldSection}\n` : ""}
=== 3. VÍ DỤ MẪU CHUẨN (${allHeaders.length} cột) ===
\`\`\`tsv
${sampleTsv}
\`\`\`

=== 4. DỮ LIỆU HOẶC YÊU CẦU CỦA TÔI ===
[Dán ghi chú / tài liệu / bảng thô / hoặc mô tả chủ đề muốn tạo lộ trình vào đây]`;

  return { allHeaders, sampleTsv, sampleCsv, prompt };
}

interface MappingEntry {
  sourceHeader: string;
  targetType: "builtin" | "custom_field" | "ignore";
  targetKey: string;
  newFieldType?: string;
}

interface PreviewResponse {
  job: {
    _id: string;
    totalRows: number;
    skippedDuplicateCount: number;
    errorCount: number;
  };
  headers: string[];
  suggestedMapping: MappingEntry[];
  rows: Array<{
    rowIndex: number;
    rawData: Record<string, string>;
    action: "insert" | "skip_duplicate" | "error";
    errorMessage: string;
  }>;
}

const BUILTIN_TARGET_OPTIONS = [
  { key: "title", label: "Nội dung học / Tiêu đề (bắt buộc)" },
  { key: "group", label: "Giai đoạn / Nhóm" },
  { key: "knowledge", label: "Kiến thức cần nắm" },
  { key: "practice", label: "Bài tập thực hành" },
  { key: "masteryLevel", label: "Mức độ thành thạo (0-4)" },
  { key: "status", label: "Trạng thái" },
  { key: "notes", label: "Ghi chú / Link" },
  { key: "nextReviewDate", label: "Ngày ôn tiếp theo (YYYY-MM-DD)" },
  { key: "position", label: "STT / Vị trí" },
];

export function ImportWizardModal({
  listId,
  workspaceName = "Workspace",
  listName = "List",
  groups = [],
  statuses = [],
  customFields = [],
  onClose,
  onImported,
}: {
  listId: string;
  workspaceName?: string;
  listName?: string;
  groups?: GroupDTO[];
  statuses?: StatusDTO[];
  customFields?: CustomFieldDTO[];
  onClose: () => void;
  onImported: () => void;
}) {
  const [preset, setPreset] = useState<DomainPreset>(() =>
    detectDomainPreset(workspaceName, listName)
  );
  const template = buildDomainTemplate({
    preset,
    workspaceName,
    listName,
    groups,
    statuses,
    customFields,
  });

  const [step, setStep] = useState<"input" | "preview" | "done">("input");
  const [sourceType, setSourceType] = useState<"paste" | "csv" | "tsv">("paste");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<MappingEntry[]>([]);
  const [duplicatePolicy, setDuplicatePolicy] = useState<
    "skip" | "allow_duplicate"
  >("skip");
  const [commitResult, setCommitResult] = useState<{
    importedCount: number;
    skippedDuplicateCount: number;
    errorCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copyFallbackNotice, setCopyFallbackNotice] = useState("");
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  function insertSample() {
    setSourceType("paste");
    setRawText(template.sampleTsv);
    setError("");
  }

  function downloadSampleCsv() {
    const blob = new Blob(["\uFEFF" + template.sampleCsv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `import-mau-${preset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyAiPrompt() {
    setCopyFallbackNotice("");
    const copied = await copyTextToClipboard(template.prompt);
    if (copied) {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
      return;
    }

    setShowPromptPreview(true);
    setCopyFallbackNotice(
      "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (hoặc Cmd+C) từ khung Prompt bên dưới."
    );
    setTimeout(() => {
      promptTextareaRef.current?.focus();
      promptTextareaRef.current?.select();
    }, 50);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSourceType(file.name.endsWith(".tsv") ? "tsv" : "csv");
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ""));
    };
    reader.readAsText(file);
  }

  async function runPreview() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId,
          sourceType,
          rawText,
          fileName,
          columnMapping: mapping.length > 0 ? mapping : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể phân tích dữ liệu");
        return;
      }
      setPreview(data);
      setMapping(data.suggestedMapping || []);
      setStep("preview");
    } finally {
      setLoading(false);
    }
  }

  async function runCommit() {
    if (!preview) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: preview.job._id,
          columnMapping: mapping,
          duplicatePolicy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import thất bại");
        return;
      }
      setCommitResult(data.job);
      setStep("done");
      onImported();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between border-b border-black/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#34c759]" />
            <div>
              <h2 className="text-base font-semibold text-[#1d1d1f]">
                Import từ Google Sheets / CSV / TSV
                <HelpTip label="Nhập dữ liệu">Dán bảng tính gồm cả hàng tiêu đề. Ghép từng cột với trường tương ứng, kiểm tra các dòng trùng và các lỗi trong bản xem trước trước khi nhập.</HelpTip>
              </h2>
              <p className="text-xs text-[#86868b]">
                Giữ nguyên dữ liệu gốc, tự phát hiện trùng lặp và tạo Custom Field nếu cần
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === "input" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 rounded-xl bg-black/[0.05] p-1">
                {(["paste", "csv", "tsv"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSourceType(st)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium ${
                      sourceType === st
                        ? "bg-white text-[#1d1d1f] shadow-sm"
                        : "text-[#6e6e73]"
                    }`}
                  >
                    {st === "paste" ? "Dán từ Google Sheets" : st.toUpperCase()}
                  </button>
                ))}
              </div>

              <label className="ios-press flex cursor-pointer items-center gap-1.5 rounded-xl bg-black/[0.05] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-black/10">
                <Upload className="h-3.5 w-3.5" />
                Chọn file .csv / .tsv
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Format Guide & Templates */}
            <div className="rounded-2xl border border-[#007aff]/20 bg-[#007aff]/[0.04] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1d1d1f]">
                    Mẫu &amp; Prompt cho: {workspaceName} / {listName}
                  </p>
                  <p className="text-[11px] text-[#6e6e73]">
                    Tự động gắn đúng Trạng thái &amp; Custom Fields của List này
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={insertSample}
                    className="ios-press rounded-lg bg-white border border-black/10 px-2.5 py-1 text-[11px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    Chèn dữ liệu mẫu
                  </button>
                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="ios-press flex items-center gap-1 rounded-lg bg-white border border-black/10 px-2.5 py-1 text-[11px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    <Download className="h-3 w-3 text-[#007aff]" />
                    Tải mẫu .CSV
                  </button>
                  <button
                    type="button"
                    onClick={copyAiPrompt}
                    className="ios-press flex items-center gap-1 rounded-lg bg-[#007aff] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0066d6]"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="h-3 w-3" /> Đã copy Prompt
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" /> Copy Prompt cho AI
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Domain preset selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#6e6e73] mr-1">
                  Loại task:
                </span>
                {(
                  [
                    { id: "programming", label: "Lập trình" },
                    { id: "english", label: "Tiếng Anh" },
                    { id: "reading", label: "Đọc sách" },
                    { id: "general", label: "Tổng quát" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPreset(item.id)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                      preset === item.id
                        ? "bg-[#007aff] text-white"
                        : "bg-white border border-black/10 text-[#48484a] hover:bg-black/5"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="text-[11px] text-[#48484a] space-y-1">
                <p>
                  • Cột chuẩn tự nhận diện cho List này:{" "}
                  <span className="font-medium text-[#1d1d1f]">
                    {template.allHeaders.join(", ")}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowPromptPreview((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#007aff] font-medium hover:underline pt-0.5"
                >
                  <Copy className="h-3 w-3" />
                  {showPromptPreview
                    ? "Ẩn mẫu Prompt"
                    : "Xem nội dung Prompt riêng cho loại task này"}
                </button>
              </div>

              {showPromptPreview && (
                <div className="space-y-1.5">
                  {copyFallbackNotice && (
                    <p className="rounded-lg bg-[#ff9500]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#9a5700]">
                      {copyFallbackNotice}
                    </p>
                  )}
                  <textarea
                    ref={promptTextareaRef}
                    readOnly
                    rows={10}
                    value={template.prompt}
                    onClick={(e) => e.currentTarget.select()}
                    className="w-full rounded-xl border border-black/10 bg-white p-2.5 font-mono text-[11px] text-[#1d1d1f] focus:border-[#007aff] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                "Copy vùng bảng từ Google Sheets (có dòng tiêu đề ở đầu) rồi dán trực tiếp vào đây...\nVí dụ:\nGiai đoạn\tNội dung học\tKiến thức cần nắm\tGhi chú\nC# Core\tBiến & Kiểu dữ liệu\tint, string, bool\tÔn lại ép kiểu"
              }
              className="w-full rounded-2xl border border-black/10 bg-[#f5f5f7] p-3.5 font-mono text-xs focus:bg-white focus:border-[#007aff] focus:outline-none"
            />

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73]"
              >
                Hủy
              </button>
              <button
                disabled={!rawText.trim() || loading}
                onClick={runPreview}
                className="ios-press rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {loading ? "Đang phân tích..." : "Tiếp tục: Ghép cột & Xem trước"}
              </button>
            </div>
          </div>
        )}

        {step === "preview" && preview && (
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1d1d1f]">
                1. Ghép cột (Column Mapping)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mapping.map((m, idx) => (
                  <div
                    key={m.sourceHeader}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7] px-3 py-2"
                  >
                    <span className="truncate text-xs font-medium text-[#1d1d1f] max-w-[140px]">
                      {m.sourceHeader}
                    </span>
                    <select
                      value={
                        m.targetType === "ignore"
                          ? "ignore:"
                          : `${m.targetType}:${m.targetKey}`
                      }
                      onChange={(e) => {
                        const [tType, tKey] = e.target.value.split(":");
                        setMapping((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  targetType: tType as MappingEntry["targetType"],
                                  targetKey: tKey || item.sourceHeader,
                                }
                              : item
                          )
                        );
                      }}
                      className="rounded-xl border border-black/10 bg-white px-2.5 py-1 text-xs max-w-[185px]"
                    >
                      <optgroup label="Trường chuẩn">
                        {BUILTIN_TARGET_OPTIONS.map((opt) => (
                          <option key={opt.key} value={`builtin:${opt.key}`}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Khác">
                        <option
                          value={`custom_field:${
                            m.targetType === "custom_field"
                              ? m.targetKey
                              : m.sourceHeader
                          }`}
                        >
                          Lưu thành Custom Field
                        </option>
                        <option value="ignore:">Bỏ qua cột này</option>
                      </optgroup>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7] px-4 py-2.5 text-xs">
              <span>
                Tổng: <strong>{preview.rows.length}</strong> dòng · Trùng tên:{" "}
                <strong className="text-[#ff9500]">
                  {preview.job.skippedDuplicateCount}
                </strong>
              </span>
              <select
                value={duplicatePolicy}
                onChange={(e) =>
                  setDuplicatePolicy(e.target.value as typeof duplicatePolicy)
                }
                className="rounded-xl border border-black/10 bg-white px-2.5 py-1 text-xs"
              >
                <option value="skip">Bỏ qua task trùng tên (Khuyên dùng)</option>
                <option value="allow_duplicate">Vẫn tạo thêm nếu trùng</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-black/[0.07]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f5f5f7] text-[#6e6e73]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Trạng thái</th>
                    {preview.headers.slice(0, 4).map((h) => (
                      <th key={h} className="px-3 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {preview.rows.slice(0, 15).map((r) => (
                    <tr key={r.rowIndex}>
                      <td className="px-3 py-2 text-[#86868b]">
                        {r.rowIndex + 1}
                      </td>
                      <td className="px-3 py-2">
                        {r.action === "insert" && (
                          <span className="rounded-full bg-[#34c759]/12 px-2 py-0.5 text-[10px] font-semibold text-[#248a3d]">
                            Sẽ nhập
                          </span>
                        )}
                        {r.action === "skip_duplicate" && (
                          <span className="rounded-full bg-[#ff9500]/12 px-2 py-0.5 text-[10px] font-semibold text-[#b25e00]">
                            Trùng tên
                          </span>
                        )}
                        {r.action === "error" && (
                          <span className="rounded-full bg-[#ff3b30]/12 px-2 py-0.5 text-[10px] font-semibold text-[#ff3b30]">
                            {r.errorMessage}
                          </span>
                        )}
                      </td>
                      {preview.headers.slice(0, 4).map((h) => (
                        <td
                          key={h}
                          className="px-3 py-2 max-w-[160px] truncate"
                        >
                          {r.rawData[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <button
                onClick={() => setStep("input")}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73] hover:bg-black/5"
              >
                Quay lại
              </button>
              <button
                disabled={loading}
                onClick={runCommit}
                className="ios-press rounded-xl bg-[#34c759] px-5 py-2 text-sm font-medium text-white hover:bg-[#2db34f] disabled:opacity-50"
              >
                {loading ? "Đang import..." : "Xác nhận Import"}
              </button>
            </div>
          </div>
        )}

        {step === "done" && commitResult && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-[#34c759] mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-[#1d1d1f]">
                Import hoàn tất!
              </h3>
              <p className="text-sm text-[#6e6e73] mt-1">
                Đã thêm <strong>{commitResult.importedCount}</strong> task mới ·
                Bỏ qua trùng: <strong>{commitResult.skippedDuplicateCount}</strong> ·
                Lỗi: <strong>{commitResult.errorCount}</strong>
              </p>
            </div>
            <button
              onClick={onClose}
              className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white"
            >
              Đóng
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
