import React, { useState, useEffect } from "react";

// Load OpenAI key from environment variables (secure)
const OPENAI_KEY = import.meta.env.VITE_OPENAI_API_KEY || "";

// Model rẻ + có vision (có thể dùng gpt-4o-mini)
const MODEL = "gpt-4o-mini";

// Prompt CHỈ chấp nhận CCCD mới (gắn chip)
const NEW_CCCD_PROMPT = `
Ảnh phải là mặt trước của Căn Cước Công Dân (CCCD) mẫu mới của Việt Nam, loại có gắn chip.

Tiêu chí CHẤP NHẬN (TRUE):
- Thẻ CCCD nền vàng / vàng nâu / vàng nhạt là chủ đạo.
- Có quốc huy Việt Nam màu đỏ - vàng ở phía trên.
- Có dòng chữ "CĂN CƯỚC CÔNG DÂN" màu đỏ ở gần phía trên.
- Có chip tiếp xúc hình chữ nhật màu vàng/đồng (hình con chip) ở bên phải (thường nằm khoảng giữa nửa phải thẻ).
- Bố cục thẻ nằm ngang, có hoa văn tròn hoặc hoa văn bảo mật đặc trưng ở nền.
- Kiểu dáng, màu sắc và bố cục tương tự CCCD gắn chip do Việt Nam cấp từ khoảng năm 2021 trở đi.

TIÊU CHÍ LOẠI (FALSE) – PHẢI TRẢ VỀ FALSE nếu:
- Là CMND 9 số màu xanh ngọc, CMND 12 số màu trắng/xám, hoặc CCCD mã vạch (không có chip).
- Là giấy tờ nước ngoài, hộ chiếu, bằng lái xe, thẻ ngân hàng, thẻ sinh viên, thẻ nhân viên, v.v.
- Là ảnh chụp người, vật, phong cảnh, màn hình, hoặc bất cứ thứ gì không phải mặt trước CCCD gắn chip.
- Thẻ giống minh hoạ, đồ chơi, mô hình vẽ, không giống thẻ thật.
- Thẻ mờ, khuất, hoặc chỉ nhìn thấy rất ít chi tiết đến mức không thể chắc chắn đó là CCCD gắn chip.

Không được đọc hoặc sử dụng thông tin cá nhân trên thẻ (họ tên, số ID, địa chỉ...). Chỉ dựa vào màu sắc, bố cục, chip và kiểu thiết kế để quyết định.
`;

export default function ImageMatchCheck({ imageUrls = [] }) {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]); // <- state cho kết quả từng ảnh
  const [err, setErr] = useState("");

  // Convert image URL to base64
  async function urlToBase64(imageUrl) {
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      throw new Error(`Failed to load image: ${error.message}`);
    }
  }

  useEffect(() => {
    // Function to check a single image
    const checkSingleImage = async (imageUrl, imageIndex) => {
      const dataUrl = await urlToBase64(imageUrl);

      const systemMessage = `
You are a strict image-to-text verifier.

Given a description and an image, decide if the image clearly matches the description of a NEW Vietnamese chip-based citizen ID card (CCCD gắn chip).

Output format:
- First line: ONLY the word TRUE or FALSE (uppercase).
- Second line: start with "Reason:" followed by one short sentence explaining your decision.

Do not output anything else. Do not extract or mention any personal data from the card.
Avoid hedging; pick the most reasonable answer.
`;

      const payload = {
        model: MODEL,
        messages: [
          {
            role: "system",
            content: systemMessage,
          },
          {
            role: "user",
            content: [
              { type: "text", text: `Description: ${NEW_CCCD_PROMPT}` },
              {
                type: "image_url",
                image_url: { url: dataUrl, detail: "low" },
              },
            ],
          },
        ],
        temperature: 0,
      };

      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENAI_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const t = await res.text();
        throw new Error(`HTTP ${res.status} - ${t}`);
      }

      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content ?? "";

      const lines = text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const firstLine = (lines[0] || "").toUpperCase();
      const isTrue = firstLine === "TRUE"; // chặt chẽ hơn: chỉ TRUE nếu đúng "TRUE"
      const reasonLine =
        lines.find((l) => l.toLowerCase().startsWith("reason:")) || "";

      return { match: isTrue, reason: reasonLine };
    };

    const autoCheck = async () => {
      if (!imageUrls || imageUrls.length === 0) {
        setErr("Không có ảnh để kiểm tra.");
        return;
      }
      if (!OPENAI_KEY) {
        setErr("Lỗi: Chưa cấu hình OpenAI API key.");
        return;
      }

      setLoading(true);
      setErr("");
      setResults([]);

      try {
        const imagesToCheck = imageUrls.slice(0, 2); // Check first 2 images
        const checkPromises = imagesToCheck.map((url, idx) =>
          checkSingleImage(url, idx)
        );

        const allResults = await Promise.all(checkPromises);
        setResults(
          allResults.map((result, idx) => ({
            imageIndex: idx,
            ...result,
          }))
        );
      } catch (e) {
        setErr(e.message || String(e));
      } finally {
        setLoading(false);
      }
    };

    autoCheck();
  }, [imageUrls]);

  return (
    <div
      style={{ maxWidth: 720, margin: "24px auto", fontFamily: "system-ui" }}
    >
      <h2>AI Image Verification - CCCD gắn chip (mới)</h2>

      {imageUrls && imageUrls.length > 0 ? (
        <>
          {/* Display images and results */}
          <div style={{ marginTop: 20 }}>
            {imageUrls.slice(0, 2).map((url, idx) => {
              const result = results.find((r) => r.imageIndex === idx);
              return (
                <div
                  key={idx}
                  style={{
                    marginBottom: 24,
                    padding: 16,
                    border: "1px solid #e5e7eb",
                    borderRadius: 12,
                    background: "#fafafa",
                  }}
                >
                  <div style={{ marginBottom: 12, fontWeight: 600 }}>
                    Ảnh {idx + 1} / {Math.min(imageUrls.length, 2)}
                  </div>
                  <img
                    src={url}
                    alt={`Image ${idx + 1}`}
                    style={{
                      width: "100%",
                      maxHeight: 300,
                      objectFit: "contain",
                      borderRadius: 8,
                      background: "#fff",
                      marginBottom: 12,
                    }}
                  />
                  {loading ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: 12,
                        color: "#666",
                      }}
                    >
                      Đang kiểm tra...
                    </div>
                  ) : result ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        borderRadius: 8,
                        background: result.match ? "#d1fae5" : "#fee2e2",
                      }}
                    >
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          background: result.match ? "#22c55e" : "#ef4444",
                          color: "white",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                        title={
                          result.match
                            ? "Ảnh là CCCD gắn chip hợp lệ"
                            : "Không phải CCCD gắn chip"
                        }
                      >
                        {result.match ? "✔" : "✖"}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, marginBottom: 4 }}>
                          {result.match
                            ? "TRUE (Ảnh là CCCD gắn chip)"
                            : "FALSE (Không phải CCCD gắn chip)"}
                        </div>
                        {result.reason && (
                          <div style={{ fontSize: 14, opacity: 0.85 }}>
                            {result.reason}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Show info about remaining images */}
          {imageUrls.length > 2 && (
            <div
              style={{
                padding: 12,
                background: "#fef3c7",
                border: "1px solid #fcd34d",
                borderRadius: 8,
                textAlign: "center",
                color: "#78350f",
                fontSize: 14,
              }}
            >
              ℹ️ Chỉ kiểm tra 2 ảnh đầu tiên. Còn {imageUrls.length - 2} ảnh
              khác.
            </div>
          )}
        </>
      ) : (
        <div
          style={{
            padding: 16,
            background: "#fff7e6",
            border: "1px solid #ffd591",
            borderRadius: 8,
            marginBottom: 16,
          }}
        >
          ⚠️ Không có ảnh để kiểm tra
        </div>
      )}

      {err && (
        <div style={{ color: "red", marginTop: 12 }}>
          <b>Lỗi:</b> {err}
        </div>
      )}
    </div>
  );
}
