export type ParsedArgs = { positionals: string[]; options: Map<string, string | true> };

const aliases: Record<string, string> = { '-m': '--message', '-n': '--limit' };

/** Options listed in valueOptions take the next argument; other --flags are booleans. */
export function parseArgs(args: readonly string[], valueOptions: readonly string[] = []): ParsedArgs {
  const positionals: string[] = [];
  const options = new Map<string, string | true>();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') {
      positionals.push(...args.slice(index + 1));
      break;
    }
    if (!arg.startsWith('-') || /^-\d/.test(arg)) {
      positionals.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const name = aliases[equals > 0 ? arg.slice(0, equals) : arg] ?? (equals > 0 ? arg.slice(0, equals) : arg);
    if (equals > 0) options.set(name, arg.slice(equals + 1));
    else if (valueOptions.includes(name)) {
      const value = args[index + 1];
      if (value === undefined) throw new Error(`${name} 값 필요`);
      options.set(name, value);
      index += 1;
    } else options.set(name, true);
  }
  return { positionals, options };
}

export function stringOption(parsed: ParsedArgs, name: string): string | undefined {
  const value = parsed.options.get(name);
  return typeof value === 'string' ? value : undefined;
}

export const flag = (parsed: ParsedArgs, name: string) => parsed.options.has(name);
