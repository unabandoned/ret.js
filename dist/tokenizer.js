"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.tokenizer = void 0;
const types_1 = require("./types");
const sets = __importStar(require("./sets"));
/**
 * Valid opening characters for capture group names.
 */
const captureGroupFirstChar = /^[a-zA-Z_$]$/i;
/**
 * Valid characters for capture group names.
 */
const captureGroupChars = /^[a-zA-Z0-9_$]$/i;
const modifierProperties = {
    i: 'ignoreCase',
    m: 'multiline',
    s: 'dotAll',
};
const isModifier = (flag) => Object.hasOwn(modifierProperties, flag);
// ASCII '0' (48) through '9' (57).
const isDigitCode = (charCode) => charCode >= 48 && charCode <= 57;
// ASCII '0' (48) through '7' (55).
const isOctalCode = (charCode) => charCode >= 48 && charCode <= 55;
// ASCII 'A'-'Z' (65-90) and 'a'-'z' (97-122).
const isLetterCode = (charCode) => (charCode >= 65 && charCode <= 90) || (charCode >= 97 && charCode <= 122);
// Converts an ASCII hex digit char code to its numeric value (0-15), or -1 if invalid.
const hexValue = (charCode) => {
    // '0'-'9' (48-57) -> 0-9
    if (charCode >= 48 && charCode <= 57)
        return charCode - 48;
    // 'A'-'F' (65-70) -> 10-15 (65 - 10 = 55)
    if (charCode >= 65 && charCode <= 70)
        return charCode - 55;
    // 'a'-'f' (97-102) -> 10-15 (97 - 10 = 87)
    if (charCode >= 97 && charCode <= 102)
        return charCode - 87;
    return -1;
};
const regexpError = (regexpStr, message) => new SyntaxError(`Invalid regular expression: /${regexpStr}/: ${message}`);
const columnError = (regexpStr, message, col) => regexpError(regexpStr, `${message} at column ${col}`);
const readNumber = (str, index) => {
    if (!isDigitCode(str.charCodeAt(index))) {
        return null;
    }
    let value = 0;
    let nextIndex = index;
    while (nextIndex < str.length && isDigitCode(str.charCodeAt(nextIndex))) {
        // Subtract ASCII '0' (48) to convert digit char code to 0-9.
        value = (value * 10) + (str.charCodeAt(nextIndex) - 48);
        nextIndex++;
    }
    return { result: value, nextIndex };
};
const readHex = (str, index, length) => {
    if (index + length > str.length) {
        return null;
    }
    let value = 0;
    for (let i = index; i < index + length; i++) {
        const digitVal = hexValue(str.charCodeAt(i));
        if (digitVal === -1) {
            return null;
        }
        value = (value * 16) + digitVal;
    }
    return { result: value, nextIndex: index + length };
};
// Reads a legacy octal escape like JavaScript does: up to three octal digits,
// as long as the value stays at most `\377` (255). `\400` is `\40` and then `0`.
// https://tc39.es/ecma262/#prod-annexB-LegacyOctalEscapeSequence
const readOctal = (str, index) => {
    let value = 0;
    let nextIndex = index;
    while (nextIndex < index + 3 && isOctalCode(str.charCodeAt(nextIndex))) {
        const nextValue = (value * 8) + (str.charCodeAt(nextIndex) - 48);
        if (nextValue > 255) {
            break;
        }
        value = nextValue;
        nextIndex++;
    }
    return { result: value, nextIndex };
};
const readEscapedChar = (str, slashIndex) => {
    // Octal escapes like `\0`, `\033`, or `\12` inside a class.
    if (isOctalCode(str.charCodeAt(slashIndex + 1))) {
        return readOctal(str, slashIndex + 1);
    }
    switch (str[slashIndex + 1]) {
        case 'u':
            return readHex(str, slashIndex + 2, 4);
        case 'x':
            return readHex(str, slashIndex + 2, 2);
        // TAB, LF, VT, FF, CR ASCII codes.
        case 't':
            return { result: 9, nextIndex: slashIndex + 2 };
        case 'n':
            return { result: 10, nextIndex: slashIndex + 2 };
        case 'v':
            return { result: 11, nextIndex: slashIndex + 2 };
        case 'f':
            return { result: 12, nextIndex: slashIndex + 2 };
        case 'r':
            return { result: 13, nextIndex: slashIndex + 2 };
        default:
            return null;
    }
};
const readSet = (escapedType) => {
    switch (escapedType) {
        case 'w':
            return sets.words();
        case 'W':
            return sets.notWords();
        case 'd':
            return sets.ints();
        case 'D':
            return sets.notInts();
        case 's':
            return sets.whitespace();
        case 'S':
            return sets.notWhitespace();
        default:
            return null;
    }
};
function readEscapedToken(str, slashIndex, inClass) {
    const escapedType = str[slashIndex + 1];
    const setToken = readSet(escapedType);
    if (setToken) {
        return { result: setToken, nextIndex: slashIndex + 2 };
    }
    if (inClass) {
        // Character classes treat \b as backspace (ASCII 8) instead of a word boundary.
        if (escapedType === 'b') {
            return { result: { type: types_1.types.CHAR, value: 8 }, nextIndex: slashIndex + 2 };
        }
    }
    else {
        if (escapedType === 'b' || escapedType === 'B') {
            return {
                result: { type: types_1.types.POSITION, value: escapedType },
                nextIndex: slashIndex + 2,
            };
        }
        // Outside character classes, decimal escapes are parsed as references first
        // and only normalized to chars later if there are not enough capture groups.
        if (escapedType !== '0') {
            const reference = readNumber(str, slashIndex + 1);
            if (reference) {
                return {
                    result: { type: types_1.types.REFERENCE, value: reference.result },
                    nextIndex: reference.nextIndex,
                };
            }
        }
    }
    if (escapedType === 'c') {
        // `\c` and a letter is a control char (`\cJ` is LF). Inside a class a digit or `_` also works.
        const code = str.charCodeAt(slashIndex + 2);
        if (isLetterCode(code) || (inClass && (isDigitCode(code) || code === 95))) {
            return { result: { type: types_1.types.CHAR, value: code % 32 }, nextIndex: slashIndex + 3 };
        }
        // Otherwise the backslash is a plain char, and `c` is read again as itself.
        return { result: { type: types_1.types.CHAR, value: 92 }, nextIndex: slashIndex + 1 };
    }
    // Unrecognized or incomplete escapes (e.g. `\a`, `\xZZ`) fall back to the literal character.
    const decoded = readEscapedChar(str, slashIndex);
    return {
        result: {
            type: types_1.types.CHAR,
            value: decoded ? decoded.result : str.charCodeAt(slashIndex + 1),
        },
        nextIndex: decoded ? decoded.nextIndex : slashIndex + 2,
    };
}
const readClassToken = (str, index) => {
    if (str[index] === '\\') {
        return readEscapedToken(str, index, true);
    }
    return {
        result: { type: types_1.types.CHAR, value: str.charCodeAt(index) },
        nextIndex: index + 1,
    };
};
const tokenizeClassAt = (str, index, regexpStr) => {
    const tokens = [];
    let i = index;
    while (i < str.length) {
        if (str[i] === ']') {
            return [tokens, i + 1];
        }
        // Trailing backslash at end of pattern cannot close the class.
        if (str[i] === '\\' && i + 1 >= str.length) {
            break;
        }
        const first = readClassToken(str, i);
        if (str[first.nextIndex] === '-' &&
            first.nextIndex + 1 < str.length &&
            str[first.nextIndex + 1] !== ']') {
            // Only char-to-char pairs become ranges; predefined sets keep the dash literal.
            // Either way the second atom is used up, so in `[\d-a-z]` the `a` cannot start a range.
            const second = readClassToken(str, first.nextIndex + 1);
            if (first.result.type === types_1.types.CHAR && second.result.type === types_1.types.CHAR) {
                if (first.result.value > second.result.value) {
                    throw columnError(regexpStr, 'Range out of order in character class', first.nextIndex);
                }
                tokens.push({
                    type: types_1.types.RANGE,
                    from: first.result.value,
                    to: second.result.value,
                });
            }
            else {
                tokens.push(first.result, { type: types_1.types.CHAR, value: 45 }, second.result);
            }
            i = second.nextIndex;
            continue;
        }
        tokens.push(first.result);
        i = first.nextIndex;
    }
    throw regexpError(regexpStr, 'Unterminated character class');
};
const readRepetition = (str, index) => {
    const min = readNumber(str, index);
    if (!min) {
        return null;
    }
    if (str[min.nextIndex] === '}') {
        return { result: { min: min.result, max: min.result }, nextIndex: min.nextIndex + 1 };
    }
    if (str[min.nextIndex] !== ',') {
        return null;
    }
    // `{n,}` is open-ended, while `{n,m}` requires a second parsed integer.
    if (str[min.nextIndex + 1] === '}') {
        return { result: { min: min.result, max: Infinity }, nextIndex: min.nextIndex + 2 };
    }
    const max = readNumber(str, min.nextIndex + 1);
    if (!max || str[max.nextIndex] !== '}') {
        return null;
    }
    return { result: { min: min.result, max: max.result }, nextIndex: max.nextIndex + 1 };
};
// Group names accept literal characters and `\uXXXX` escapes (including `\u003E` for `>`).
const readGroupNameChar = (str, index) => {
    if (str[index] === '\\' && str[index + 1] === 'u') {
        const hex = readHex(str, index + 2, 4);
        if (hex) {
            return { result: String.fromCharCode(hex.result), nextIndex: hex.nextIndex };
        }
    }
    return { result: str[index], nextIndex: index + 1 };
};
const readGroupName = (str, index, regexpStr) => {
    const first = readGroupNameChar(str, index);
    if (!first.result || !captureGroupFirstChar.test(first.result)) {
        throw columnError(regexpStr, `Invalid capture group name, character '${str[index]}' after '<'`, index + 1);
    }
    let name = first.result;
    let i = first.nextIndex;
    while (i < str.length) {
        const next = readGroupNameChar(str, i);
        if (!captureGroupChars.test(next.result)) {
            if (next.result === '>') {
                return { result: name, nextIndex: next.nextIndex };
            }
            break;
        }
        name += next.result;
        i = next.nextIndex;
    }
    throw columnError(regexpStr, `Unclosed capture group name, expected '>', found '${str[i]}'`, i + 1);
};
// Defer throwing or resolving `\k` until the end of the pattern: in JS non-`u`/`v`
// mode, `\k` is only a named back-reference (or syntax error) if at least one named
// capturing group exists anywhere in the pattern (including after `\k`); otherwise
// `\k` is a literal `k`.
const readNamedReference = (str, index, regexpStr) => {
    if (str[index + 1] !== '<') {
        return { error: columnError(regexpStr, 'Invalid named reference', index) };
    }
    try {
        const parsedName = readGroupName(str, index + 2, regexpStr);
        return {
            result: { type: types_1.types.REFERENCE, value: 0, name: parsedName.result },
            nextIndex: parsedName.nextIndex,
        };
    }
    catch (err) {
        return { error: err };
    }
};
/**
 * Tokenizes a regular expression (that is currently a string)
 * @param regexpStr String of regular expression to be tokenized
 * @param flags Optional regex flags string (e.g. `'is'`)
 */
const tokenizer = (regexpStr, flags) => {
    let i = 0, c;
    let start = { type: types_1.types.ROOT, stack: [] };
    if (flags) {
        start.flags = flags;
    }
    // Keep track of current clause/group and stack.
    let currentGroup = start;
    let currentStack = start.stack;
    let groupStack = [];
    let dotAll = !!flags?.includes('s');
    let dotAllStack = [];
    let referenceQueue = [];
    let namedReferenceQueue = null;
    let hasNamedGroup = false;
    let groupCount = 0;
    const repeatError = (col) => columnError(regexpStr, 'Nothing to repeat', col - 1);
    const pushRepetition = (min, max, col) => {
        if (currentStack.length === 0) {
            throw repeatError(col);
        }
        currentStack.push({
            type: types_1.types.REPETITION,
            min,
            max,
            value: currentStack.pop(),
        });
    };
    const tokenizeModifiers = (group, index) => {
        const modifier = {
            ignoreCase: null,
            multiline: null,
            dotAll: null,
        };
        let enable = true;
        let hasFlag = false;
        while (index < regexpStr.length) {
            const flag = regexpStr[index];
            if (isModifier(flag)) {
                const property = modifierProperties[flag];
                if (modifier[property] !== null) {
                    throw columnError(regexpStr, 'Repeated flag in flag group', index);
                }
                modifier[property] = enable;
                hasFlag = true;
            }
            else if (flag === '-') {
                if (!enable) {
                    throw columnError(regexpStr, 'Multiple dashes in flag group', index);
                }
                enable = false;
            }
            else {
                break;
            }
            index++;
        }
        if (!hasFlag && regexpStr[index] === ':') {
            throw columnError(regexpStr, 'Invalid flag group', index);
        }
        if (regexpStr[index] !== ':') {
            throw columnError(regexpStr, 'Invalid group', index);
        }
        group.modifier = modifier;
        group.remember = false;
        return index + 1;
    };
    const str = regexpStr;
    // Iterate through each character in string.
    while (i < str.length) {
        switch (c = str[i++]) {
            // Handle escaped characters, inclues a few sets.
            case '\\': {
                if (i === str.length) {
                    throw regexpError(regexpStr, '\\ at end of pattern');
                }
                if (str[i] === 'k') {
                    const parsed = readNamedReference(str, i, regexpStr);
                    namedReferenceQueue ??= [];
                    if ('error' in parsed) {
                        namedReferenceQueue.push(parsed);
                    }
                    else {
                        currentStack.push(parsed.result);
                        namedReferenceQueue.push({
                            reference: parsed.result,
                            stack: currentStack,
                            index: currentStack.length - 1,
                            raw: str.slice(i, parsed.nextIndex),
                        });
                        i = parsed.nextIndex;
                        break;
                    }
                }
                const escaped = readEscapedToken(str, i - 1, false);
                currentStack.push(escaped.result);
                if (escaped.result.type === types_1.types.REFERENCE) {
                    referenceQueue.push({
                        reference: escaped.result,
                        stack: currentStack,
                        index: currentStack.length - 1,
                        digits: str.slice(i, escaped.nextIndex),
                    });
                }
                i = escaped.nextIndex;
                break;
            }
            // Positionals.
            case '^':
                currentStack.push({ type: types_1.types.POSITION, value: '^' });
                break;
            case '$':
                currentStack.push({ type: types_1.types.POSITION, value: '$' });
                break;
            // Handle custom sets.
            case '[': {
                // Check if this class is 'anti' i.e. [^abc].
                let not;
                if (str[i] === '^') {
                    not = true;
                    i++;
                }
                else {
                    not = false;
                }
                // Get all the characters in class.
                let classTokens = tokenizeClassAt(str, i, regexpStr);
                // Advance index past closing ']'.
                i = classTokens[1];
                currentStack.push({
                    type: types_1.types.SET,
                    set: classTokens[0],
                    not,
                });
                break;
            }
            // Class of any character (except line terminators unless dotAll is active).
            case '.':
                currentStack.push(sets.anyChar(dotAll));
                break;
            // Push group onto stack.
            case '(': {
                // Create group.
                let group = {
                    type: types_1.types.GROUP,
                    stack: [],
                    remember: true,
                };
                // If this is a special kind of group.
                if (str[i] === '?') {
                    c = str[i + 1];
                    i += 2;
                    // A lookbehind, `(?<=` or `(?<!`, is handled like the matching lookahead.
                    if (c === '<' && (str[i] === '=' || str[i] === '!')) {
                        group.lookBehind = true;
                        c = str[i++];
                    }
                    // Match if followed by (or preceded by, for a lookbehind).
                    if (c === '=') {
                        group.followedBy = true;
                        group.remember = false;
                        // Match if not followed by (or not preceded by, for a lookbehind).
                    }
                    else if (c === '!') {
                        group.notFollowedBy = true;
                        group.remember = false;
                    }
                    else if (c === '<') {
                        const parsedName = readGroupName(str, i, regexpStr);
                        group.name = parsedName.result;
                        i = parsedName.nextIndex;
                    }
                    else if (c === ':') {
                        group.remember = false;
                    }
                    else if (isModifier(c) || c === '-') {
                        i = tokenizeModifiers(group, i - 1);
                    }
                    else if (c === '\\') {
                        throw columnError(regexpStr, 'Invalid group', i - 1);
                    }
                    else {
                        throw columnError(regexpStr, `Invalid group, character '${c}' after '?'`, i - 1);
                    }
                }
                // Named groups are numbered together with the unnamed ones.
                if (group.remember) {
                    groupCount += 1;
                    if (group.name) {
                        hasNamedGroup = true;
                    }
                }
                // Insert subgroup into current group stack.
                currentStack.push(group);
                // Remember the current group for when the group closes.
                groupStack.push(currentGroup);
                dotAllStack.push(dotAll);
                if (group.modifier && group.modifier.dotAll !== null) {
                    dotAll = group.modifier.dotAll;
                }
                // Make this new group the current group.
                currentGroup = group;
                currentStack = group.stack;
                break;
            }
            // Pop group out of stack.
            case ')':
                if (groupStack.length === 0) {
                    throw columnError(regexpStr, 'Unmatched )', i - 1);
                }
                currentGroup = groupStack.pop();
                dotAll = dotAllStack.pop();
                // Check if this group has a PIPE.
                // To get back the correct active stack.
                currentStack = currentGroup.options ?
                    currentGroup.options[currentGroup.options.length - 1] :
                    currentGroup.stack;
                break;
            // Use pipe character to give more choices.
            case '|': {
                // Create array where options are if this is the first PIPE
                // in this clause.
                if (!currentGroup.options) {
                    currentGroup.options = [currentGroup.stack];
                    delete currentGroup.stack;
                }
                // Create a new stack and add to options for rest of clause.
                let stack = [];
                currentGroup.options.push(stack);
                currentStack = stack;
                break;
            }
            // Repetition.
            // For every repetition, remove last element from current stack
            // then insert back a RANGE object.
            // This design is chosen because there could be more than
            // one repetition symbols in a regex i.e. `a?+{2,3}`.
            case '{': {
                const repetition = readRepetition(str, i);
                if (repetition !== null) {
                    const startCol = i;
                    i = repetition.nextIndex;
                    pushRepetition(repetition.result.min, repetition.result.max, startCol);
                }
                else {
                    currentStack.push({
                        type: types_1.types.CHAR,
                        value: 123,
                    });
                }
                break;
            }
            case '?': {
                if (currentStack.length === 0) {
                    throw repeatError(i);
                }
                const lastToken = currentStack[currentStack.length - 1];
                if (lastToken && lastToken.type === types_1.types.REPETITION) {
                    const repetition = lastToken;
                    if (repetition.lazy) {
                        throw repeatError(i);
                    }
                    repetition.lazy = true;
                    break;
                }
                pushRepetition(0, 1, i);
                break;
            }
            case '+':
                pushRepetition(1, Infinity, i);
                break;
            case '*':
                pushRepetition(0, Infinity, i);
                break;
            // Default is a character that is not `\[](){}?+*^$`.
            default:
                currentStack.push({
                    type: types_1.types.CHAR,
                    value: c.charCodeAt(0),
                });
        }
    }
    // Check if any groups have not been closed.
    if (groupStack.length !== 0) {
        throw regexpError(regexpStr, 'Unterminated group');
    }
    updateReferences(referenceQueue, groupCount);
    if (namedReferenceQueue) {
        updateNamedReferences(namedReferenceQueue, hasNamedGroup ? start : null, regexpStr);
    }
    return start;
};
exports.tokenizer = tokenizer;
const collectNamedGroups = (node, namedGroups, counter = { count: 0 }) => {
    const branches = node.options ?? [node.stack];
    for (const branch of branches) {
        for (let token of branch) {
            while (token.type === types_1.types.REPETITION) {
                token = token.value;
            }
            if (token.type === types_1.types.GROUP) {
                if (token.remember) {
                    counter.count += 1;
                    if (token.name && !namedGroups.has(token.name)) {
                        namedGroups.set(token.name, counter.count);
                    }
                }
                collectNamedGroups(token, namedGroups, counter);
            }
        }
    }
};
const replaceWithChars = (refToken, stack, index, values) => {
    const chars = values.map((value) => ({ type: types_1.types.CHAR, value }));
    const slot = stack[index];
    // If no quantifier followed `refToken`, it still sits directly at `stack[index]`.
    if (slot === refToken) {
        stack.splice(index, 1, ...chars);
        return;
    }
    // A trailing quantifier (e.g. `\18?`, `\k<bar>?`) popped `refToken` out of
    // `stack[index]` and wrapped it in one or more REPETITION tokens; attach the
    // last char to the innermost quantifier and splice the leading chars before it.
    let rep = slot;
    while (rep.value !== refToken) {
        rep = rep.value;
    }
    rep.value = chars.pop();
    stack.splice(index, 0, ...chars);
};
function updateNamedReferences(namedReferenceQueue, root, regexpStr) {
    if (root) {
        const namedGroups = new Map();
        collectNamedGroups(root, namedGroups);
        for (const elem of namedReferenceQueue) {
            if ('error' in elem) {
                throw elem.error;
            }
            const groupIndex = namedGroups.get(elem.reference.name);
            if (!groupIndex) {
                throw regexpError(regexpStr, 'Invalid named capture referenced');
            }
            elem.reference.value = groupIndex;
        }
        return;
    }
    // Without any named capturing groups in the pattern, `\k` is a literal `k` in non-`u`/`v` JS regexes.
    for (const elem of namedReferenceQueue.reverse()) {
        if ('error' in elem)
            continue;
        replaceWithChars(elem.reference, elem.stack, elem.index, Array.from(elem.raw, ch => ch.charCodeAt(0)));
    }
}
/**
 * This is a side effecting function that changes references to chars
 * if there are not enough capturing groups to reference
 * See: https://github.com/fent/ret.js/pull/39#issuecomment-1006475703
 * See: https://github.com/fent/ret.js/issues/38
 */
function updateReferences(referenceQueue, groupCount) {
    // Note: We go through the queue in reverse order so
    // that index we use is correct even if we have to add
    // multiple tokens to one stack
    for (const elem of referenceQueue.reverse()) {
        if (groupCount < elem.reference.value) {
            // If there is nothing to reference then turn this into char tokens:
            // an octal escape of up to three digits, or a lone `8` or `9`,
            // followed by the rest of the digits as plain chars.
            // https://github.com/fent/ret.js/pull/39#issuecomment-1008229226
            const { digits } = elem;
            const first = isOctalCode(digits.charCodeAt(0)) ?
                readOctal(digits, 0) :
                { result: digits.charCodeAt(0), nextIndex: 1 };
            const values = [first.result];
            for (const char of digits.slice(first.nextIndex)) {
                values.push(char.charCodeAt(0));
            }
            replaceWithChars(elem.reference, elem.stack, elem.index, values);
        }
    }
}
