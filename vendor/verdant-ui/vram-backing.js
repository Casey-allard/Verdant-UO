// Generated from afflom/VerdantUI b1bd7ff14859259d047a73c16d3de03c4421fa20. Apache-2.0.
// Distribution change: selected generic extent readers, with TypeScript types removed.
export const OPFS_MAX_SYNC_IO_BYTES = 16 * 1024 * 1024;
export class MemoryBackingStore {
    kind = 'memory';
    modelId;
    byteLength;
    isPersistent = false;
    bytes;
    constructor(modelId, source){
        this.modelId = modelId;
        this.bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
        this.byteLength = this.bytes.byteLength;
    }
    readRange(fileOffset, dst, dstOffset = 0, length = dst.byteLength - dstOffset) {
        if (fileOffset < 0 || fileOffset >= this.byteLength || length <= 0) {
            return 0;
        }
        const readable = Math.min(length, this.byteLength - fileOffset, dst.byteLength - dstOffset);
        if (readable <= 0) return 0;
        dst.set(this.bytes.subarray(fileOffset, fileOffset + readable), dstOffset);
        return readable;
    }
    rawView() {
        return this.bytes;
    }
    close() {
        this.bytes = new Uint8Array(0);
    }
}
export class OpfsSyncBackingStore {
    kind = 'opfs-sync';
    modelId;
    byteLength;
    isPersistent = true;
    handle;
    constructor(modelId, handle, byteLength){
        this.modelId = modelId;
        this.handle = handle;
        this.byteLength = byteLength ?? handle.getSize();
    }
    readRange(fileOffset, dst, dstOffset = 0, length = dst.byteLength - dstOffset) {
        if (!this.handle) {
            throw new Error(`OPFS backing store "${this.modelId}" is already closed.`);
        }
        if (fileOffset < 0 || fileOffset >= this.byteLength || length <= 0) {
            return 0;
        }
        const readable = Math.min(length, this.byteLength - fileOffset, dst.byteLength - dstOffset);
        if (readable <= 0) return 0;
        let totalRead = 0;
        while(totalRead < readable){
            const chunkLen = Math.min(OPFS_MAX_SYNC_IO_BYTES, readable - totalRead);
            const start = dstOffset + totalRead;
            const targetView = start === 0 && chunkLen === dst.byteLength ? dst : dst.subarray(start, start + chunkLen);
            const n = this.handle.read(targetView, {
                at: fileOffset + totalRead
            });
            if (n <= 0) break;
            totalRead += n;
        }
        return totalRead;
    }
    close() {
        if (this.handle) {
            try {
                this.handle.close();
            } catch  {}
            this.handle = null;
        }
    }
}
