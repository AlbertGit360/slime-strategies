// The message a holder signs to reveal a private strategy. Shared by the browser and the server.
export const revealMessage = (address: string, time: number) =>
  `StratMint: reveal the private rules of strategy ${address}.\nTime: ${time}\nThis signature costs nothing and sends no transaction.`;

// The message a Pro Pass holder signs to start a Pro session on this browser.
export const proMessage = (wallet: string, time: number) =>
  `StratMint: start a Pro session for ${wallet}.\nTime: ${time}\nThis signature costs nothing and sends no transaction.`;
