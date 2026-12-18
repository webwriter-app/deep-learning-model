import type { ReactiveControllerHost } from "lit";

/** Resolve the id authored through a reference option, within this document or shadow root. */
export function sourceWidget<T extends HTMLElement>(host: HTMLElement, id: string, tag: string) {
    const root = host.getRootNode();
    if (!id || !("getElementById" in root)) return null;
    const source = (root as Document | ShadowRoot).getElementById(id);
    return source?.localName === tag && source.matches(":defined") ? source as T : null;
}

/** Follow a selected source across upgrades, undo, replacement and reconnection. */
export class WidgetReference<T extends HTMLElement> {
    private readonly observer = new MutationObserver(() => this.sync());
    private root?: Node;
    private source: T | null = null;

    constructor(
        private host: HTMLElement & ReactiveControllerHost,
        private id: () => string,
        private tag: string,
        private event: string,
        private changed: () => void,
    ) {
        host.addController(this);
    }

    get value() { return this.source; }

    hostConnected() {
        this.host.requestUpdate();
    }

    hostUpdate() {
        if (!this.host.isConnected) return;
        const root = this.id() ? this.host.getRootNode() : undefined;
        if (root !== this.root) {
            this.observer.disconnect();
            this.root = root;
            if (root) {
                this.observer.observe(root, { subtree: true, childList: true, attributeFilter: ["id"] });
                const registry = this.host.ownerDocument.defaultView?.customElements;
                if (registry && !registry.get(this.tag)) registry.whenDefined(this.tag).then(() => this.sync());
            }
        }
        this.sync();
    }

    private sync() {
        if (!this.host.isConnected) return;
        const next = sourceWidget<T>(this.host, this.id(), this.tag);
        if (this.source === next) return;
        this.source?.removeEventListener(this.event, this.changed);
        this.source = next;
        next?.addEventListener(this.event, this.changed);
        this.changed();
    }

    hostDisconnected() {
        this.observer.disconnect();
        this.root = undefined;
        this.source?.removeEventListener(this.event, this.changed);
        this.source = null;
    }
}
