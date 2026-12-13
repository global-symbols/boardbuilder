import {AfterViewInit, Directive, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output} from '@angular/core';

// Labels shrink to fit their box, the same rule as the PDF (BoardToPdf#draw_text): they are never cut off,
// and shrinking goes on below the readable size down to FIT_TEXT_MIN_PX, which only stops the search.
export const FIT_TEXT_MIN_PX = 1;
// A builder cell's size depends on the screen, so "too small to read" is relative: below this share of the
// label's normal size. The PDF preview reports the printed size in points.
export const FIT_TEXT_SMALL_RATIO = 0.6;

/**
 * Shrinks a label until it fits its box, in 0.5px steps from the size the CSS gives it.
 *
 * The host is the box: it must get its size from the layout, not from the text (e.g. a flex item with
 * min-height: 0). The text goes in a single child element, which is measured:
 *
 *   <div class="caption" [appFitText]="cell.caption" (fitTextSmall)="..."><span>{{cell.caption}}</span></div>
 *
 * Fits again when the text changes and when the box is resized.
 */
@Directive({
  selector: '[appFitText]',
  host: { '[style.overflow]': '"hidden"' }
})
export class FitTextDirective implements AfterViewInit, OnChanges, OnDestroy {

  // The text shown. Fitting runs again when it changes.
  @Input('appFitText') text: string;

  // True when the text had to shrink below FIT_TEXT_SMALL_RATIO of its normal size, false otherwise.
  // Emitted after the first fit and whenever it changes.
  @Output() fitTextSmall = new EventEmitter<boolean>();

  private small: boolean | null = null;
  private frame: number | null = null;
  private observer: ResizeObserver | null = null;
  private destroyed = false;

  constructor(private el: ElementRef<HTMLElement>, private zone: NgZone) { }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.schedule());
        this.observer.observe(this.el.nativeElement);
      }
      // Web fonts change the text's size without resizing the box.
      (document as any).fonts?.ready?.then(() => this.schedule());
    });
    this.schedule();
  }

  ngOnChanges(): void {
    this.schedule();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.observer?.disconnect();
    if (this.frame !== null) { cancelAnimationFrame(this.frame); }
  }

  private schedule(): void {
    if (this.destroyed) { return; }
    this.zone.runOutsideAngular(() => {
      if (this.frame !== null) { cancelAnimationFrame(this.frame); }
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.fit();
      });
    });
  }

  /** Sets the largest font size, in 0.5px steps, at which the text fits. Exposed for tests. */
  fit(): void {
    const host = this.el.nativeElement;
    const content = host.firstElementChild as HTMLElement | null;
    host.style.fontSize = '';
    // Hidden, or nothing to fit.
    if (!content || !host.clientWidth || !host.clientHeight) { return; }

    const base = parseFloat(getComputedStyle(host).fontSize);
    let size = base;
    if (this.overflows(host, content)) {
      // Binary search over half pixels: low always fits (or is the floor), high never does.
      let low = FIT_TEXT_MIN_PX * 2;
      let high = Math.floor(base * 2);
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        host.style.fontSize = `${mid / 2}px`;
        if (this.overflows(host, content)) { high = mid; } else { low = mid; }
      }
      size = low / 2;
      host.style.fontSize = `${size}px`;
    }

    this.report(size < base * FIT_TEXT_SMALL_RATIO);
  }

  private overflows(host: HTMLElement, content: HTMLElement): boolean {
    return content.offsetHeight > host.clientHeight + 0.5 || content.scrollWidth > content.clientWidth + 0.5;
  }

  private report(small: boolean): void {
    if (small === this.small) { return; }
    this.small = small;
    this.zone.run(() => this.fitTextSmall.emit(small));
  }
}
