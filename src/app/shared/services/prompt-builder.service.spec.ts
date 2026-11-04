import { PromptBuilderService } from './prompt-builder.service';
import { StyleConfig, StyleUiState } from '@data/services/ai-symbol-state.service';

describe('PromptBuilderService', () => {
  const builder = new PromptBuilderService('en');

  function state(culture: string): StyleUiState {
    return {
      selectedStyle: 'Mulberry',
      cultureText: culture,
      cultureEnabled: true,
      availableStyles: []
    };
  }

  function config(partial: Partial<StyleConfig>): StyleConfig {
    return {
      culture: { enabled: true, defaultValue: '' },
      ...partial
    };
  }

  it('puts culture before the subject for a LoRA style', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a girl eating an apple',
      styleState: state('Indian'),
      styleConfig: config({ loraTrigger: 'gs_mulberry', prompt: '' })
    });

    expect(prompt).toBe('gs_mulberry, Indian girl eating an apple.');
  });

  it('omits the culture clause when the field is empty', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a girl eating an apple',
      styleState: state('  '),
      styleConfig: config({ loraTrigger: 'gs_mulberry', prompt: '' })
    });

    expect(prompt).toBe('gs_mulberry, a girl eating an apple.');
  });

  it('keeps the style sentence after the subject', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a girl eating an apple.',
      styleState: state('Japanese'),
      styleConfig: config({
        prompt: 'Minimalist cartoon symbol, at most three flat colours, thick black outline, plain white background.'
      })
    });

    expect(prompt).toBe(
      'Japanese girl eating an apple. Minimalist cartoon symbol, at most three flat colours, thick black outline, plain white background.'
    );
  });

  it('describes an uploaded image when there is no typed subject', () => {
    const prompt = builder.buildPrompt({
      mode: 'image',
      userPrompt: '',
      styleState: state('Indian'),
      styleConfig: config({ loraTrigger: 'gs_mulberry', prompt: '' })
    });

    expect(prompt).toBe('gs_mulberry, Redraw this symbol from everyday Indian life.');
  });

  it('attaches culture to an object rather than its setting', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a red bus',
      styleState: state('Indian'),
      styleConfig: config({ loraTrigger: 'gs_mulberry', prompt: '' })
    });

    expect(prompt).toBe('gs_mulberry, Indian red bus.');
  });

  it('puts culture before a subject that starts with a verb', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'running',
      styleState: state('Indian'),
      styleConfig: config({ loraTrigger: 'gs_mulberry', prompt: '' })
    });

    expect(prompt).toBe('gs_mulberry, Indian running.');
  });

  it('removes one leading article in any case', () => {
    ['The girl eating', 'an old man reading', 'A boy and a girl'].forEach(userPrompt => {
      const prompt = builder.buildPrompt({
        mode: 'text',
        userPrompt,
        styleState: state('Indian'),
        styleConfig: config({ prompt: '' })
      });

      expect(prompt).not.toMatch(/^Indian (a|an|the) /i);
    });

    expect(builder.buildPrompt({
      mode: 'text',
      userPrompt: 'A boy and a girl',
      styleState: state('Indian'),
      styleConfig: config({ prompt: '' })
    })).toBe('Indian boy and a girl.');
  });

  it('keeps the letter A and words that only start with an article', () => {
    const expected: { [userPrompt: string]: string } = {
      'A is for apple': 'Indian A is for apple.',
      'A to Z': 'Indian A to Z.',
      'a and b': 'Indian a and b.',
      'a': 'Indian a.',
      'another boy': 'Indian another boy.',
      'theatre': 'Indian theatre.'
    };

    Object.entries(expected).forEach(([userPrompt, result]) =>
      expect(builder.buildPrompt({
        mode: 'text',
        userPrompt,
        styleState: state('Indian'),
        styleConfig: config({ prompt: '' })
      })).withContext(userPrompt).toBe(result));
  });

  it('keeps articles in a non-English build', () => {
    const prompt = new PromptBuilderService('es').buildPrompt({
      mode: 'text',
      userPrompt: 'a la playa',
      styleState: state('Indian'),
      styleConfig: config({ prompt: '' })
    });

    expect(prompt).toBe('Indian a la playa.');
  });

  it('leaves the description as typed when there is no culture', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a boy running',
      styleState: state(''),
      styleConfig: config({ prompt: '' })
    });

    expect(prompt).toBe('a boy running.');
  });

  it('capitalises each word of the culture', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a boy running',
      styleState: state('south asian'),
      styleConfig: config({ prompt: '' })
    });

    expect(prompt).toBe('South Asian boy running.');
  });

  it('ignores culture text when the style has culture disabled', () => {
    const prompt = builder.buildPrompt({
      mode: 'text',
      userPrompt: 'a red bus',
      styleState: state('Indian'),
      styleConfig: config({
        culture: { enabled: false, defaultValue: '' },
        prompt: 'Realistic symbol on a plain white background.'
      })
    });

    expect(prompt).toBe('a red bus. Realistic symbol on a plain white background.');
  });

  // Culture is not released yet: the box shows "Coming soon" and every shipped style keeps it off.
  it('ships with culture disabled for every style', async () => {
    const configs: { [style: string]: StyleConfig } = await (await fetch('/assets/ai-style-configs.json')).json();

    expect(Object.keys(configs).length).toBeGreaterThan(0);
    Object.entries(configs).forEach(([style, styleConfig]) =>
      expect(styleConfig.culture?.enabled).withContext(style).toBeFalse());
  });
});
