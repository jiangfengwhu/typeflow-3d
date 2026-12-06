/**
 * Xiaohongshu Mini-Tool JS API Bridge (following online minitool doc & js-api.md).
 * - Strictly gates versioned APIs by client buildVersion (dropping trailing 3 build digits).
 * - Uses container Storage (9.46+) inside XHS without falling back to browser storage on unknown/error.
 * - Uses vibrateShort (9.50+) for mechanical haptic clicks inside XHS.
 * - Uses writeTempFile + saveImageToPhotosAlbum (9.42+) / postNote for card export inside XHS.
 */

interface XhsLaunchOptions {
  miniToolEnv?: {
    buildVersion?: string | number;
    userDataPath?: string;
  };
}

interface XhsMiniToolApi {
  getLaunchOptions?: () => Promise<XhsLaunchOptions>;
  setStorage?: (opts: { key: string; data: string; encrypt?: boolean }) => Promise<{ errMsg?: string }>;
  getStorage?: (opts: { key: string; encrypt?: boolean }) => Promise<{ data?: string | null; errMsg?: string }>;
  vibrateShort?: (opts: { type: 'light' | 'medium' | 'heavy' }) => Promise<{ errMsg?: string }>;
  writeTempFile?: (opts: { data: string }) => Promise<{ filePath: string; errMsg?: string }>;
  saveImageToPhotosAlbum?: (opts: { filePath: string }) => Promise<{ errMsg?: string }>;
  postNote?: (opts: {
    title?: string;
    content?: string;
    pageType?: 'photo_publish' | 'video_publish' | 'slides_edit';
    mediaInfo: {
      image_resources?: Array<{ url: string }>;
      video_resources?: { video_url: string; cover_url?: string };
      live_photo_resources?: Array<{ url: string; video_url: string }>;
    };
  }) => Promise<{ errMsg?: string }>;
}

interface XhsWindow extends Window {
  xhs?: {
    launchOptions?: XhsLaunchOptions;
    miniTool?: XhsMiniToolApi;
  };
}

const STORAGE_MIN_CLIENT_VERSION = 9460;
const VIBRATE_MIN_CLIENT_VERSION = 9500;
const SAVE_ALBUM_MIN_CLIENT_VERSION = 9420;
const LIVE_PHOTO_MIN_CLIENT_VERSION = 9430;

let cachedBuildVersion: number | null = null;

export function getClientVersion(buildVersion: string | number | undefined): number {
  return Math.floor((Number(buildVersion) || 0) / 1000);
}

export function isClientVersionAtLeast(
  buildVersion: string | number | undefined,
  minimumClientVersion: number
): boolean {
  return getClientVersion(buildVersion) >= minimumClientVersion;
}

export function isXhsContainer(): boolean {
  if (typeof window === 'undefined') return false;
  const xhs = (window as XhsWindow).xhs;
  return Boolean(xhs && xhs.miniTool);
}

function readBuildVersion(launchOptions?: XhsLaunchOptions): number {
  const miniToolEnv = launchOptions && launchOptions.miniToolEnv;
  return Number(miniToolEnv && miniToolEnv.buildVersion) || 0;
}

export async function getXhsBuildVersion(): Promise<number> {
  if (cachedBuildVersion !== null && cachedBuildVersion > 0) {
    return cachedBuildVersion;
  }
  if (typeof window === 'undefined') return 0;
  const xhs = (window as XhsWindow).xhs;
  const syncVersion = readBuildVersion(xhs && xhs.launchOptions);
  if (syncVersion > 0) {
    cachedBuildVersion = syncVersion;
    return syncVersion;
  }
  const miniTool = xhs && xhs.miniTool;
  if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
    return 0;
  }
  try {
    const opts = await miniTool.getLaunchOptions();
    const version = readBuildVersion(opts);
    cachedBuildVersion = version;
    return version;
  } catch (_err) {
    return 0;
  }
}

export async function triggerKeyHaptic(
  strength: 'light' | 'medium' | 'heavy',
  enabled: boolean
): Promise<void> {
  if (!enabled || typeof window === 'undefined') return;
  const xhs = (window as XhsWindow).xhs;
  const miniTool = xhs && xhs.miniTool;
  if (miniTool && typeof miniTool.vibrateShort === 'function') {
    const buildVersion = await getXhsBuildVersion();
    if (isClientVersionAtLeast(buildVersion, VIBRATE_MIN_CLIENT_VERSION)) {
      try {
        await miniTool.vibrateShort({ type: strength });
      } catch (_err) {
        // Gracefully ignore haptic errors on unsupported hardware
      }
    }
  }
}

export async function loadPersistedState<T>(key: string): Promise<T | null> {
  if (typeof window === 'undefined') return null;

  if (isXhsContainer()) {
    const miniTool = (window as XhsWindow).xhs && (window as XhsWindow).xhs!.miniTool;
    const buildVersion = await getXhsBuildVersion();
    if (
      !miniTool ||
      typeof miniTool.getStorage !== 'function' ||
      !isClientVersionAtLeast(buildVersion, STORAGE_MIN_CLIENT_VERSION)
    ) {
      return null;
    }
    try {
      const res = await miniTool.getStorage({ key });
      if (!res || res.data === null || typeof res.data !== 'string') return null;
      return JSON.parse(res.data) as T;
    } catch (_err) {
      return null;
    }
  }

  // Outside Xiaohongshu container (standard browser preview)
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (_err) {
    return null;
  }
}

export async function savePersistedState<T>(key: string, value: T): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch (_err) {
    return false;
  }

  if (isXhsContainer()) {
    const miniTool = (window as XhsWindow).xhs && (window as XhsWindow).xhs!.miniTool;
    const buildVersion = await getXhsBuildVersion();
    if (
      !miniTool ||
      typeof miniTool.setStorage !== 'function' ||
      !isClientVersionAtLeast(buildVersion, STORAGE_MIN_CLIENT_VERSION)
    ) {
      return false;
    }
    try {
      const result = await miniTool.setStorage({ key, data: serialized });
      return Boolean(result && result.errMsg === 'setStorage:ok');
    } catch (_err) {
      return false;
    }
  }

  // Outside Xiaohongshu container (standard browser preview)
  try {
    window.localStorage.setItem(key, serialized);
    return true;
  } catch (_err) {
    return false;
  }
}

export async function saveCardToAlbumXhs(
  dataUrl: string
): Promise<{ ok: boolean; message: string }> {
  if (!isXhsContainer()) {
    return {
      ok: false,
      message: '长按或右键下方卡片即可保存到相册',
    };
  }
  const miniTool = (window as XhsWindow).xhs && (window as XhsWindow).xhs!.miniTool;
  const buildVersion = await getXhsBuildVersion();
  if (
    !miniTool ||
    typeof miniTool.saveImageToPhotosAlbum !== 'function' ||
    !isClientVersionAtLeast(buildVersion, SAVE_ALBUM_MIN_CLIENT_VERSION)
  ) {
    return {
      ok: false,
      message: '当前客户端版本暂不支持直接保存，请长按图片保存',
    };
  }

  try {
    let targetPath = dataUrl;
    if (typeof miniTool.writeTempFile === 'function') {
      const tempRes = await miniTool.writeTempFile({ data: dataUrl });
      if (tempRes && tempRes.filePath) {
        targetPath = tempRes.filePath;
      }
    }
    await miniTool.saveImageToPhotosAlbum({ filePath: targetPath });
    return { ok: true, message: '已保存至系统相册' };
  } catch (_err) {
    return { ok: false, message: '保存未完成，请检查相册权限或长按保存' };
  }
}

export async function postNoteXhs(
  dataUrl: string,
  title: string,
  content: string
): Promise<{ ok: boolean; message: string }> {
  if (!isXhsContainer()) {
    return {
      ok: false,
      message: '在小红书小工具内可直接一键发笔记',
    };
  }
  const miniTool = (window as XhsWindow).xhs && (window as XhsWindow).xhs!.miniTool;
  if (!miniTool || typeof miniTool.postNote !== 'function') {
    return { ok: false, message: '当前环境暂不支持发布笔记' };
  }

  try {
    let mediaUrl = dataUrl;
    if (typeof miniTool.writeTempFile === 'function') {
      const tempRes = await miniTool.writeTempFile({ data: dataUrl });
      if (tempRes && tempRes.filePath) {
        mediaUrl = tempRes.filePath;
      }
    }
    const cleanTitle = Array.from(title.trim() || 'BOX 打字机便签')
      .slice(0, 20)
      .join('');
    const cleanBody = Array.from(content.trim()).slice(0, 960).join('');
    await miniTool.postNote({
      title: cleanTitle,
      content: cleanBody,
      pageType: 'photo_publish',
      mediaInfo: {
        image_resources: [{ url: mediaUrl }],
      },
    });
    return { ok: true, message: '已唤起小红书笔记发布页' };
  } catch (_err) {
    return { ok: false, message: '唤起发布页失败，请先保存图片后发布' };
  }
}

export async function postLiveNoteXhs(opts: {
  coverDataUrl: string;
  videoDataUrl?: string;
  title: string;
  content: string;
}): Promise<{ ok: boolean; message: string }> {
  const { coverDataUrl, videoDataUrl, title, content } = opts;
  if (!isXhsContainer()) {
    return {
      ok: false,
      message: '在小红书小工具内可直接一键发布 Live 实况笔记（当前网页环境请先下载视频或保存封面）',
    };
  }
  const miniTool = (window as XhsWindow).xhs && (window as XhsWindow).xhs!.miniTool;
  if (!miniTool || typeof miniTool.postNote !== 'function') {
    return { ok: false, message: '当前环境暂不支持发布笔记' };
  }

  const cleanTitle = Array.from(title.trim() || 'BOX 打字机实况')
    .slice(0, 20)
    .join('');
  const cleanBody = Array.from(content.trim()).slice(0, 960).join('');

  try {
    let coverUrl = coverDataUrl;
    if (coverDataUrl && typeof miniTool.writeTempFile === 'function') {
      const coverTemp = await miniTool.writeTempFile({ data: coverDataUrl });
      if (coverTemp && coverTemp.filePath) {
        coverUrl = coverTemp.filePath;
      }
    }

    let videoUrl = '';
    if (videoDataUrl) {
      if (typeof miniTool.writeTempFile === 'function') {
        const videoTemp = await miniTool.writeTempFile({ data: videoDataUrl });
        if (videoTemp && videoTemp.filePath) {
          videoUrl = videoTemp.filePath;
        }
      } else {
        videoUrl = videoDataUrl;
      }
    }

    if (videoUrl) {
      const buildVersion = await getXhsBuildVersion();
      if (isClientVersionAtLeast(buildVersion, LIVE_PHOTO_MIN_CLIENT_VERSION)) {
        try {
          await miniTool.postNote({
            title: cleanTitle,
            content: cleanBody,
            pageType: 'slides_edit',
            mediaInfo: {
              live_photo_resources: [{ url: coverUrl, video_url: videoUrl }],
            },
          });
          return { ok: true, message: '已唤起小红书实况（Live Photo）发布页' };
        } catch (_liveErr) {
          // Fall back to video_publish if slides_edit rejects on this device/codec
        }
      }

      await miniTool.postNote({
        title: cleanTitle,
        content: cleanBody,
        pageType: 'video_publish',
        mediaInfo: {
          video_resources: {
            video_url: videoUrl,
            cover_url: coverUrl || undefined,
          },
        },
      });
      return { ok: true, message: '已唤起小红书视频笔记发布页' };
    }

    await miniTool.postNote({
      title: cleanTitle,
      content: cleanBody,
      pageType: 'photo_publish',
      mediaInfo: {
        image_resources: [{ url: coverUrl }],
      },
    });
    return {
      ok: true,
      message: '当前容器未生成可用视频流，已以实况高清封面唤起图文发布页',
    };
  } catch (_err) {
    return { ok: false, message: '唤起实况发布页失败，请先保存相册后手动发布' };
  }
}
