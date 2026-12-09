// No ads in the web build.
export const useAds = () => ({ ready: false, privacyChoices: false });
export const startAds = async () => undefined;
export const showPrivacyChoices = async () => undefined;
export const ADS_SUPPORTED = false;
