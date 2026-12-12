export function askThen(message: string, proceed: () => void) {
  const ask = (globalThis as { galenConfirm?: (m: string, onYes: () => void) => void }).galenConfirm;
  if (ask) ask(message, proceed);
  else if (confirm(message)) proceed();
}

export function confirmAsk(message: string): Promise<boolean> {
  const ask = (globalThis as { galenConfirmAsync?: (m: string) => Promise<boolean> }).galenConfirmAsync;
  return ask ? ask(message) : Promise.resolve(confirm(message));
}
