import { afterEach, describe, expect, it, vi } from 'vitest';
import chatAi from '../services/chatAi.js';

const { getConfiguredChatAiReply } = chatAi;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('configured chat AI provider', () => {
  it('reports missing provider configuration instead of returning a canned answer', async () => {
    vi.stubEnv('CHAT_AI_API_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getConfiguredChatAiReply('Xin chào', []))
      .rejects.toMatchObject({ code: 'CHAT_AI_NOT_CONFIGURED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the current message and recent conversation to the configured provider', async () => {
    vi.stubEnv('CHAT_AI_API_KEY', 'test-key');
    vi.stubEnv('CHAT_AI_BASE_URL', 'https://ai.example/v1/');
    vi.stubEnv('CHAT_AI_MODEL', 'test-model');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '  Cước phí tùy tuyến.  ' } }] })
    });
    vi.stubGlobal('fetch', fetchMock);

    const reply = await getConfiguredChatAiReply('Cước giao hàng bao nhiêu?', [
      { sender_type: 'customer', message: 'Xin chào' },
      { sender_type: 'bot', message: 'Mình có thể hỗ trợ.' }
    ]);

    expect(reply).toBe('Cước phí tùy tuyến.');
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('https://ai.example/v1/chat/completions'),
      expect.objectContaining({ method: 'POST' })
    );
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(requestBody.model).toBe('test-model');
    expect(requestBody.messages.slice(-3)).toEqual([
      { role: 'user', content: 'Xin chào' },
      { role: 'assistant', content: 'Mình có thể hỗ trợ.' },
      { role: 'user', content: 'Cước giao hàng bao nhiêu?' }
    ]);
  });

  it('strips markdown symbols from the reply', async () => {
    vi.stubEnv('CHAT_AI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '## Cước phí\n* **Tiêu chuẩn**: `24h`' } }] })
    }));

    await expect(getConfiguredChatAiReply('Cước?', [])).resolves.toBe('Cước phí\n- Tiêu chuẩn: 24h');
  });

  it.each([
    [401, 'API key AI không hợp lệ hoặc không có quyền sử dụng dịch vụ.'],
    [404, 'Không tìm thấy model hoặc endpoint AI. Vui lòng kiểm tra CHAT_AI_BASE_URL và CHAT_AI_MODEL.'],
    [429, 'Dịch vụ AI đang quá tải hoặc đã hết hạn mức. Vui lòng thử lại sau.'],
    [503, 'Nhà cung cấp AI đang gặp sự cố. Vui lòng thử lại sau.']
  ])('reports a useful message for provider HTTP %i', async (status, message) => {
    vi.stubEnv('CHAT_AI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => ({ error: { message: 'provider detail' } })
    }));

    await expect(getConfiguredChatAiReply('Xin chào', []))
      .rejects.toThrow(message);
  });
});
