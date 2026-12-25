import { Root } from './types';
/**
 * Tokenizes a regular expression (that is currently a string)
 * @param regexpStr String of regular expression to be tokenized
 * @param flags Optional regex flags string (e.g. `'is'`)
 */
export declare const tokenizer: (regexpStr: string, flags?: string) => Root;
