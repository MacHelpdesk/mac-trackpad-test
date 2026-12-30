import { renderApp } from '../src/app';
import { Session } from '../src/core/session';
import { setLocale } from '../src/i18n';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('renderApp', () => {
  it('掛載六個 section 與語言選單；不支援的面板顯示降級卡', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const session = new Session();
    renderApp(root, session, { forceTouch: false, gesture: false, touchDevice: false });
    expect(root.querySelectorAll('section')).toHaveLength(6);
    const select = root.querySelector('#lang-select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect([...select.options].map((o) => o.value)).toEqual(['zh-TW', 'en', 'ja']);
    expect([...select.options].map((o) => o.textContent)).toEqual(['繁體中文', 'English', '日本語']);
    expect(root.querySelectorAll('.notice-card')).toHaveLength(2);
    expect(session.skipped.sort()).toEqual(['force', 'pinch']);
  });

  it('裝置選單：預設 builtin、切 magic 寫入 session 並顯示藍牙提示', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const session = new Session();
    renderApp(root, session, { forceTouch: true, gesture: true, touchDevice: false });
    const device = root.querySelector('#device-select') as HTMLSelectElement;
    expect(device).not.toBeNull();
    expect(device.value).toBe('builtin');
    expect(session.deviceType).toBe('builtin');
    const note = root.querySelector('#device-note') as HTMLElement;
    expect(note.hidden).toBe(true);

    device.value = 'magic';
    device.dispatchEvent(new Event('change', { bubbles: true }));
    expect(session.deviceType).toBe('magic');
    expect(note.hidden).toBe(false);

    device.value = 'builtin';
    device.dispatchEvent(new Event('change', { bubbles: true }));
    expect(session.deviceType).toBe('builtin');
    expect(note.hidden).toBe(true);
  });

  it('已有數據時切換裝置：保留數據並提醒會改標成新裝置；沒有數據時不提醒', () => {
    setLocale('zh-TW');
    const root = document.createElement('div');
    document.body.appendChild(root);
    const session = new Session();
    renderApp(root, session, { forceTouch: true, gesture: true, touchDevice: false });
    const device = root.querySelector('#device-select') as HTMLSelectElement;
    const keep = root.querySelector('#device-keep-note') as HTMLElement;
    const choose = (v: string) => { device.value = v; device.dispatchEvent(new Event('change', { bubbles: true })); };

    choose('magic');
    expect(keep.hidden).toBe(true);
    choose('builtin');

    root.querySelector('.trail-canvas')!.dispatchEvent(new MouseEvent('mousemove', { clientX: 5, clientY: 5 }));
    const before = session.trail.maxHz;
    expect(before).toBeGreaterThan(0);
    choose('magic');
    expect(keep.hidden).toBe(false);
    expect(session.trail.maxHz).toBe(before);

    const lang = root.querySelector('#lang-select') as HTMLSelectElement;
    const zh = keep.textContent;
    lang.value = 'en';
    lang.dispatchEvent(new Event('change', { bubbles: true }));
    expect(keep.textContent).not.toBe(zh);
  });

  it('render 前已選 magic：選單與提示初始狀態同步（verify #3 R1 blocking）', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const session = new Session();
    session.deviceType = 'magic';
    renderApp(root, session, { forceTouch: true, gesture: true, touchDevice: false });
    expect((root.querySelector('#device-select') as HTMLSelectElement).value).toBe('magic');
    expect((root.querySelector('#device-note') as HTMLElement).hidden).toBe(false);
  });

  it('裝置選單不讓瀏覽器還原舊的選擇：還原不會觸發 change，畫面會和匯出的裝置不一致', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    renderApp(root, new Session(), { forceTouch: true, gesture: true, touchDevice: false });
    expect((root.querySelector('#device-select') as HTMLSelectElement).getAttribute('autocomplete')).toBe('off');
  });

  it('觸控裝置顯示 banner', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    renderApp(root, new Session(), { forceTouch: false, gesture: false, touchDevice: true });
    expect(root.querySelector('.banner')).not.toBeNull();
  });

  it('語言選單切換換字（en 與 ja）', () => {
    setLocale('zh-TW'); // 固定起點，消除測試順序依賴（verify R1 加固）
    const root = document.createElement('div');
    document.body.appendChild(root);
    renderApp(root, new Session(), { forceTouch: true, gesture: true, touchDevice: false });
    const select = root.querySelector('#lang-select') as HTMLSelectElement;
    const before = root.querySelector('h1')!.textContent;

    select.value = 'en';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const enTitle = root.querySelector('h1')!.textContent;
    expect(enTitle).not.toBe(before);

    select.value = 'ja';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const jaTitle = root.querySelector('h1')!.textContent;
    expect(jaTitle).not.toBe(enTitle);
    expect(jaTitle).not.toBe(before);
  });

  it('頁面語言標示跟著介面語言：啟動時與切換後', () => {
    setLocale('ja'); // 等同偵測到日文瀏覽器後啟動
    const root = document.createElement('div');
    document.body.appendChild(root);
    document.documentElement.lang = 'zh-Hant'; // index.html 的初始值
    renderApp(root, new Session(), { forceTouch: true, gesture: true, touchDevice: false });
    expect(document.documentElement.lang).toBe('ja');

    const select = root.querySelector('#lang-select') as HTMLSelectElement;
    for (const l of ['en', 'zh-TW', 'ja']) {
      select.value = l;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.documentElement.lang).toBe(l);
    }
  });

  it('匯出按鈕寫出目前選的介面語言', async () => {
    setLocale('zh-TW');
    const writeText = vi.fn((_text: string) => Promise.resolve());
    vi.stubGlobal('navigator', { userAgent: 'test-ua', clipboard: { writeText } });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const root = document.createElement('div');
    document.body.appendChild(root);
    renderApp(root, new Session(), { forceTouch: true, gesture: true, touchDevice: false });
    const select = root.querySelector('#lang-select') as HTMLSelectElement;
    select.value = 'ja';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    (root.querySelector('#export-btn') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelector('#export-status')!.textContent).toBe('コピーしました ✓'));
    expect(JSON.parse(writeText.mock.calls[0][0]).language).toBe('ja');
  });
});
