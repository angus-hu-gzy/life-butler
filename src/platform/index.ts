import { Capacitor } from '@capacitor/core';
import type { IPlatformBridge } from '@/platform/bridge';
import { AndroidBridge } from '@/platform/androidBridge';
import { WebBridge } from '@/platform/webBridge';

export type { IPlatformBridge, ISpeechProvider, PickedImageResult } from '@/platform/bridge';

export const platformBridge: IPlatformBridge = Capacitor.isNativePlatform()
  ? new AndroidBridge()
  : new WebBridge();
