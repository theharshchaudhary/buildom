import { requireOptionalNativeModule } from 'expo';

export interface FirebaseValues {
  projectId: string;
  appId: string;
  apiKey: string;
  senderId: string;
}

/** Null where the native part does not exist: Expo Go, the web preview and iOS. */
export default requireOptionalNativeModule<{ configure(values: FirebaseValues): Promise<boolean> }>('BuildomPush');
