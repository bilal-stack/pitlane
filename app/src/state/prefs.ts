import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDED = 'onboarded';

export const isOnboarded = () => AsyncStorage.getItem(ONBOARDED).then((v) => v === '1').catch(() => false);
export const markOnboarded = () => AsyncStorage.setItem(ONBOARDED, '1').catch(() => undefined);
