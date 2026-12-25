import { describe, expect, it } from "vitest";
import { isEmbeddedBrowser } from "./embeddedBrowser";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A.250205.002";
const CHROMIUM = "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36";
const X5 = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

describe("isEmbeddedBrowser", () => {
  it.each([
    ["Facebook on iOS", `${IOS} Mobile/22F76 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBBV/750000000;FBDV/iPhone17,1;FBMD/iPhone;FBSN/iOS;FBSV/18.5;FBSS/3;FBLC/vi_VN]`],
    ["Facebook on Android", `${ANDROID}; wv) ${CHROMIUM} [FB_IAB/FB4A;FBAV/520.0.0.44.99;]`],
    ["Instagram on iOS", `${IOS} Mobile/22F76 Instagram 390.0.0.28.85 (iPhone17,1; iOS 18_5; en_US; en; scale=3.00; 1206x2622; 750000000)`],
    ["Threads on iOS", `${IOS} Mobile/22F76 Barcelona 390.0.0.28.85 (iPhone17,1; iOS 18_5; en_US; en; scale=3.00; 1206x2622; 750000000)`],
    ["Messenger on iOS", `${IOS} Mobile/22F76 [FBAN/MessengerForiOS;FBAV/515.0.0.33.108;FBDV/iPhone17,1;FBSN/iOS;FBSV/18.5]`],
    ["Messenger on Android", `${ANDROID}; wv) ${CHROMIUM} [FB_IAB/Orca-Android;FBAV/515.0.0.33.108;]`],
    ["LINE on iOS", `${IOS} Mobile/15E148 Safari Line/15.9.0`],
    ["LINE on Android", `${ANDROID}; wv) ${CHROMIUM} Line/15.9.0/IAB`],
    ["WeChat on iOS", `${IOS} Mobile/15E148 MicroMessenger/8.0.60(0x18003c2f) NetType/WIFI Language/zh_CN`],
    ["WeChat on Android", `${ANDROID}) ${X5} XWEB/1340129 MMWEBSDK/20250503 MicroMessenger/8.0.60.2860(0x28003C55) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64`],
    ["Weibo on iOS", `${IOS} Mobile/15E148 Weibo (iPhone17,1__weibo__15.5.2__iphone__os18.5)`],
    ["Weibo on Android", `${ANDROID}) ${X5} Weibo (Google-Pixel 9__weibo__15.5.2__android__android15)`],
    ["Xiaohongshu on iOS", `${IOS} Mobile/15E148 xhsdiscover/8.84 (iPhone; iOS 18.5; Scale/3.00)`],
    ["Xiaohongshu on Android", `${ANDROID}) ${X5} XiaoHongShu/8.84.0`],
    ["TikTok on iOS", `${IOS} Mobile/22F76 musical_ly_40.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/vi Region/VN BytedanceWebview/d8a21c6`],
    ["TikTok on Android", `${ANDROID}) ${X5} trill_400104 JsSdk/1.0 NetType/WIFI AppName/trill app_version/40.1.4 ByteLocale/vi BytedanceWebview/d8a21c6`],
    ["Zalo on iOS", `${IOS} Mobile/22F76 Zalo iOS/250601 ZaloTheme/light ZaloLanguage/vn`],
    ["Zalo on Android", `${ANDROID}) ${X5} Zalo android/25060100 ZaloTheme/light ZaloLanguage/vi`],
    ["X on iOS", `${IOS} Mobile/22F76 Twitter for iPhone/11.10`],
    ["X on Android", `${ANDROID}; wv) ${CHROMIUM} TwitterAndroid`],
    ["another app on Android", `${ANDROID}; wv) ${CHROMIUM}`],
  ])("recognizes %s", (_, userAgent) => {
    expect(isEmbeddedBrowser(userAgent)).toBe(true);
  });

  it.each([
    ["Safari on iPhone", `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`],
    ["Chrome on iPhone", `${IOS} CriOS/140.0.7339.39 Mobile/15E148 Safari/604.1`],
    ["the site saved to an iPhone home screen", `${IOS} Mobile/15E148`],
    ["Chrome on Android", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36"],
    ["Samsung Internet", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36"],
    ["Edge on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0"],
    ["Safari on Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15"],
    ["Firefox on Linux", "Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0"],
    ["an empty header", ""],
    ["a missing header", null],
  ])("leaves %s alone", (_, userAgent) => {
    expect(isEmbeddedBrowser(userAgent)).toBe(false);
  });
});
