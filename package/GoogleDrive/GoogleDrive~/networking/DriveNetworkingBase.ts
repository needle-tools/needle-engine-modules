import type { NetworkConnection } from "@needle-tools/engine";

import { BaseApiProvider } from "../BaseApiProvider";
import { DriveClient } from "../DriveClient";

export abstract class DriveNetworkingBase extends BaseApiProvider {
    constructor(client: DriveClient) {
        super(client);
    }

    enable() {

    }

    disable() {
        this.stopListenAll();
    }

    onDisconnect() { }

    subs: { key: string, cb: Parameters<NetworkConnection["beginListen"]>[1] }[] = [];

    beginListen(evt: string, cb: Parameters<NetworkConnection["beginListen"]>[1]) {
        const r = this.context.connection.beginListen(evt, cb);
        this.subs.push({ key: evt, cb: r });
    }

    stopListenAll(clear: boolean = true) {
        for (const sub of this.subs) {
            this.context.connection.stopListening(sub.key, sub.cb);
        }
        if (clear)
            this.subs.length = 0;
    }

}