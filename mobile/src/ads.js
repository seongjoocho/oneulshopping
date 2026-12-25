/* AdMob: 동의(UMP) → iOS 추적 허용(ATT) → 하단 배너 + 피드 중간 네이티브 광고 */
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  NativeAdFeed,
  NativeAdPluginEvents,
  NativeAdTemplate,
} from '@capacitor-community/admob';

export const NATIVE_FEED_ID = 'shopping-feed';
export const NATIVE_SLOT_KEY = 'feed-middle';
const BANNER_GAP = 4; // 플로팅 독 위로 띄우는 여백 (px)
const root = document.documentElement;

/** 광고를 요청해도 되는지 확인합니다. */
async function gatherConsent(platform, useTestAds) {
  let canRequestAds = false;
  let privacyOptions = false;
  try {
    let info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
      info = await AdMob.showConsentForm();
    }
    canRequestAds = info.canRequestAds;
    privacyOptions = info.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch (err) {
    // 테스트 앱 ID 에는 동의 메시지가 없어 실패할 수 있습니다. 실제 ID 에서는 동의를 확인하지 못하면 광고를 요청하지 않습니다.
    console.warn('[오늘의쇼핑] 광고 동의 정보 확인 실패', err);
    canRequestAds = useTestAds;
  }
  if (canRequestAds && platform === 'ios') {
    const { status } = await AdMob.trackingAuthorizationStatus();
    if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
  }
  return { canRequestAds, privacyOptions };
}

/** 하단 배너는 WebView 위에 그려지므로 화면 맨 아래의 플로팅 독 바로 위로 띄웁니다. */
function dockTopMargin() {
  const dock = document.getElementById('dock');
  if (!dock) return BANNER_GAP;
  return Math.max(0, window.innerHeight - dock.getBoundingClientRect().top) + BANNER_GAP;
}

function bannerHeight() {
  if (!root.classList.contains('os-banner')) return 0;
  return (parseFloat(root.style.getPropertyValue('--os-banner-h')) || 0) + BANNER_GAP * 2;
}

async function startBanner(adId) {
  await AdMob.addListener(BannerAdPluginEvents.SizeChanged, ({ height }) => {
    root.classList.toggle('os-banner', height > 0);
    root.style.setProperty('--os-banner-h', `${height}px`);
  });
  await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => console.warn('[오늘의쇼핑] 배너 로드 실패', err));
  await AdMob.showBanner({
    adId,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    margin: dockTopMargin(),
  });
}

/* 앱은 라이트/다크 테마가 있으므로 광고 카드 색상도 현재 테마에 맞춥니다 (광고를 처음 불러올 때의 테마로 고정). */
function nativeStyle() {
  const dark = root.dataset.theme === 'dark';
  return dark
    ? {
        backgroundColor: '#151A28', borderColor: '#262D42', borderWidth: 1, cornerRadius: 20,
        headlineColor: '#F3F5F9', bodyColor: '#A7AFBF',
        callToActionBackgroundColor: '#8CA2FF', callToActionTextColor: '#0B0E16',
      }
    : {
        backgroundColor: '#FFFFFF', borderColor: '#E5E7EF', borderWidth: 1, cornerRadius: 20,
        headlineColor: '#1D1D1F', bodyColor: '#6E6E73',
        callToActionBackgroundColor: '#3D5AFE', callToActionTextColor: '#FFFFFF',
      };
}

async function startNative(adId, onReady) {
  const feed = await NativeAdFeed.create({
    feedId: NATIVE_FEED_ID,
    adId,
    template: NativeAdTemplate.Small,
    // 고정 헤더와 플로팅 독(과 하단 배너) 아래로 광고가 겹쳐 보이지 않도록 표시 영역을 제한합니다.
    visibleArea: () => {
      const header = document.getElementById('header');
      const dock = document.getElementById('dock');
      if (!header || !dock) return undefined;
      const top = header.getBoundingClientRect().bottom;
      const bottom = dock.getBoundingClientRect().top - bannerHeight();
      return { x: 0, y: top, width: window.innerWidth, height: Math.max(0, bottom - top) };
    },
    style: nativeStyle(),
  });
  await feed.addListener(NativeAdPluginEvents.FailedToLoad, (err) => {
    console.warn('[오늘의쇼핑] 네이티브 광고 로드 실패', err);
    root.classList.remove('os-native-ad');
  });
  root.classList.add('os-native-ad');
  onReady?.();
}

export const showPrivacyOptions = () => AdMob.showPrivacyOptionsForm();

export async function startAds({ platform, ids, useTestAds, onPrivacyOptions, onNativeAd }) {
  const { canRequestAds, privacyOptions } = await gatherConsent(platform, useTestAds);
  if (privacyOptions) onPrivacyOptions();
  if (!canRequestAds) return;
  await AdMob.initialize();
  const results = await Promise.allSettled([startBanner(ids.bannerId), startNative(ids.nativeId, onNativeAd)]);
  for (const result of results) {
    if (result.status === 'rejected') console.warn('[오늘의쇼핑] 광고 시작 실패', result.reason);
  }
}
