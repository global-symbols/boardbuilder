import { Inject, Injectable, LOCALE_ID } from '@angular/core';
import { PromptOptions } from '@data/models/ai-symbol.interfaces';

// A leading article, unless the next word shows it is the letter A ("A is for apple", "A to Z").
const LEADING_ARTICLE = /^(a|an|the)\s+(?!(is|for|and|or|to|of|b)\b)/i;

@Injectable({
  providedIn: 'root'
})
export class PromptBuilderService {

  constructor(@Inject(LOCALE_ID) private locale: string) {}

  buildPrompt(options: PromptOptions): string {
    const { mode, userPrompt, styleState, styleConfig } = options;
    const trigger = styleConfig?.loraTrigger?.trim() || '';
    const styleSentence = this.sentence(styleConfig?.prompt || '');
    const culture = styleConfig?.culture?.enabled ? this.capitalise((styleState.cultureText || '').trim()) : '';

    let subject = this.sentence(userPrompt || '');
    if (!subject && mode === 'image') {
      subject = culture
        ? `Redraw this symbol from everyday ${culture} life`
        : 'Redraw this symbol';
    } else if (subject && culture) {
      // A leading adjective attaches culture to the subject; a trailing clause also styled the background.
      subject = `${culture} ${this.isEnglish() ? subject.replace(LEADING_ARTICLE, '') : subject}`;
    }

    const parts = [subject, styleSentence].filter(part => part.length > 0);
    let fullPrompt = parts.join('. ');
    if (fullPrompt && !/[.!?]$/.test(fullPrompt)) {
      fullPrompt = `${fullPrompt}.`;
    }
    if (trigger) {
      fullPrompt = fullPrompt ? `${trigger}, ${fullPrompt}` : trigger;
    }
    return fullPrompt;
  }

  private sentence(value: string): string {
    return value.trim().replace(/^[.\s]+/, '').replace(/[.!\s]+$/, '');
  }

  private capitalise(value: string): string {
    return value.replace(/(^|\s)(\S)/g, (_, space, letter) => space + letter.toUpperCase());
  }

  // Articles are only removed from English descriptions; other languages keep the description as typed.
  private isEnglish(): boolean {
    return (this.locale || '').toLowerCase().split('-')[0] === 'en';
  }
}
