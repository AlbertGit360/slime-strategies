// The message a holder signs to reveal a private strategy. Shared by the browser and the server.
export const revealMessage = (address: string, time: number) =>
  `Slime Strategies: reveal the private rules of strategy ${address}.\nTime: ${time}\nThis signature costs nothing and sends no transaction.`;
