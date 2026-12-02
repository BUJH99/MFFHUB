

export function hasFlag(args: string[], names: string[]): boolean {
  return args.some((arg) => names.includes(arg));
}

export function getOption(args: string[], names: string[], fallback?: string): string | undefined {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    for (const name of names) {
      if (arg === name) {
        return args[index + 1] ?? fallback;
      }
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1);
      }
    }
  }
  return fallback;
}
