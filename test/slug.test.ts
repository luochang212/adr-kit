import { describe, expect, it } from 'vitest';
import { slugify } from '../src/core/slug.js';

describe('slugify', () => {
  it('lowercases and dashes spaces', () => {
    expect(slugify('Use SQLite for Storage')).toBe('use-sqlite-for-storage');
  });

  it('keeps CJK characters', () => {
    expect(slugify('使用 SQLite 存储')).toBe('使用-sqlite-存储');
  });

  it('strips punctuation', () => {
    expect(slugify('  Hello, World!  ')).toBe('hello-world');
  });

  it('falls back for empty input', () => {
    expect(slugify('!!!')).toBe('untitled');
  });

  it('does not end on the dash the length cap cuts', () => {
    // The cap lands one character into a word, which leaves the separator
    // that preceded it dangling at the end of the file name.
    expect(slugify('x'.repeat(79) + ' y')).toBe('x'.repeat(79));
    // A cut that lands after a whole letter keeps that letter and its separator.
    expect(slugify('x'.repeat(78) + '-yy')).toBe('x'.repeat(78) + '-y');
  });

  it('produces a name every supported file system accepts', () => {
    // Windows rejects these in a path segment; a record titled "Bold & <markup>"
    // must still be writable there.
    expect(slugify('Bold & <markup>')).toBe('bold-markup');
    expect(slugify('a<b>c:d"e/f\\g|h?i*j')).not.toMatch(/[<>:"/\\|?*]/);
    expect(slugify('使用 SQLite 存储')).not.toMatch(/[<>:"/\\|?*]/);
  });
});
