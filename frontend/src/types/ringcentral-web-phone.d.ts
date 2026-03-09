declare module "ringcentral-web-phone" {
  interface SipInfo {
    authorizationId: string;
    domain: string;
    outboundProxy: string;
    outboundProxyBackup: string;
    username: string;
    password: string;
    stunServers: string[];
  }

  interface WebPhoneOptions {
    sipInfo: SipInfo;
    autoAnswer?: boolean;
  }

  export default class WebPhone {
    constructor(options: WebPhoneOptions);
    start(): Promise<void>;
    dispose(): Promise<void>;
    call(callee: string, callerId?: string): Promise<unknown>;
    on(event: string, callback: (session: unknown) => void): void;
    callSessions: unknown[];
  }
}
