'use strict';

// Khung chat chỉ hiện chữ thuần, nên bỏ ký hiệu Markdown nếu model vẫn chèn vào.
function boMarkdown(text) {
  return text
    .replace(/\*\*|__|`/g, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^([ \t]*)\*[ \t]+/gm, '$1- ')
    .replace(/^[ \t]*\|?[ \t:|-]*-{3,}[ \t:|-]*$\n?/gm, '')
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, row) => row.split('|').map((cell) => cell.trim()).join(' - '))
    .trim();
}

async function goiNhaCungCap(payload) {
  const apiKey = process.env.CHAT_AI_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error('Trợ lý AI chưa được cấu hình. Hãy thêm CHAT_AI_API_KEY vào môi trường backend.');
    error.code = 'CHAT_AI_NOT_CONFIGURED';
    throw error;
  }

  const baseUrl = (process.env.CHAT_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.CHAT_AI_MODEL || 'gpt-4o-mini';
  let endpoint;
  try {
    endpoint = new URL(`${baseUrl}/chat/completions`);
  } catch {
    throw new Error('CHAT_AI_BASE_URL không phải URL hợp lệ.');
  }
  if (!['https:', 'http:'].includes(endpoint.protocol)) {
    throw new Error('CHAT_AI_BASE_URL phải sử dụng HTTP hoặc HTTPS.');
  }

  let response;
  try {
    response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model, ...payload }),
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    console.error('Không kết nối được nhà cung cấp chatbot:', error.name || 'FetchError');
    throw new Error(error.name === 'TimeoutError' || error.name === 'AbortError'
      ? 'Dịch vụ AI phản hồi quá lâu. Vui lòng thử lại sau.'
      : 'Không kết nối được dịch vụ AI. Vui lòng kiểm tra cấu hình backend.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    // Gemini (endpoint kiểu OpenAI) bọc lỗi trong một mảng.
    const detail = (Array.isArray(result) ? result[0] : result)?.error?.message;
    console.error('Nhà cung cấp chatbot trả lỗi:', response.status, `model=${model}`, `host=${endpoint.host}`, detail || 'No response body');
    if (response.status === 401 || response.status === 403) {
      throw new Error('API key AI không hợp lệ hoặc không có quyền sử dụng dịch vụ.');
    }
    if (response.status === 404) {
      throw new Error('Không tìm thấy model hoặc endpoint AI. Vui lòng kiểm tra CHAT_AI_BASE_URL và CHAT_AI_MODEL.');
    }
    if (response.status === 429) {
      throw new Error('Dịch vụ AI đang quá tải hoặc đã hết hạn mức. Vui lòng thử lại sau.');
    }
    if (response.status >= 500) {
      throw new Error('Nhà cung cấp AI đang gặp sự cố. Vui lòng thử lại sau.');
    }
    throw new Error(`Nhà cung cấp AI từ chối yêu cầu (mã ${response.status}). Vui lòng kiểm tra API key, model và endpoint.`);
  }
  return result;
}

async function getConfiguredChatAiReply(message, history) {
  const result = await goiNhaCungCap({
      temperature: 0.4,
      max_tokens: 1500,
      messages: [
        {
          role: 'system',
          content: 'Bạn là trợ lý CSKH Smart Logistics, trả lời bằng tiếng Việt rõ ràng, ngắn gọn và lịch sự. Chỉ hướng dẫn các nghiệp vụ giao nhận, tạo đơn, cước phí, trạng thái vận đơn, COD và hàng hoàn. Không yêu cầu hoặc tiết lộ mật khẩu, thông tin đăng nhập, dữ liệu thanh toán hay thông tin cá nhân nhạy cảm. Không tự khẳng định thông tin vận đơn nếu chưa được tra cứu bằng công cụ. Chỉ viết văn bản thuần, không dùng Markdown (không dùng **, #, bảng hay dấu `); nếu cần liệt kê thì đánh số 1, 2, 3 hoặc dùng dấu gạch đầu dòng.'
        },
        ...history.filter((item) => String(item.message || '').trim()).map((item) => ({
          role: item.sender_type === 'bot' ? 'assistant' : 'user',
          content: item.message
        })),
        { role: 'user', content: message }
      ]
  });
  const reply = result?.choices?.[0]?.message?.content;
  if (typeof reply !== 'string' || !reply.trim()) {
    throw new Error('Dịch vụ AI chưa trả về câu trả lời. Vui lòng thử lại.');
  }
  return boMarkdown(reply).slice(0, 4000);
}

module.exports = { getConfiguredChatAiReply, goiNhaCungCap, boMarkdown };
