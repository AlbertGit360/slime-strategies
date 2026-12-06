// A System Program SOL transfer as a Umi instruction (no extra dependency needed).
import { publicKey, type Instruction, type Signer } from "@metaplex-foundation/umi";

export const LAMPORTS = 1_000_000_000;
export const toLamports = (sol: number) => BigInt(Math.round(sol * LAMPORTS));

export function transferSolIx(from: Signer, to: string, lamports: bigint): Instruction {
  const data = new Uint8Array(12);
  const view = new DataView(data.buffer);
  view.setUint32(0, 2, true); // SystemInstruction::Transfer
  view.setBigUint64(4, lamports, true);
  return {
    programId: publicKey("11111111111111111111111111111111"),
    keys: [
      { pubkey: from.publicKey, isSigner: true, isWritable: true },
      { pubkey: publicKey(to), isSigner: false, isWritable: true },
    ],
    data,
  };
}
