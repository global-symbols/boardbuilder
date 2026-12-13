import {Component} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FIT_TEXT_MIN_PX, FitTextDirective} from './fit-text.directive';

@Component({
  template: `
    <div id="box" style="width: 120px; height: 20px; font-size: 16px; line-height: 1.2"
         [appFitText]="text" (fitTextSmall)="small = $event"><span style="display: block">{{text}}</span></div>`
})
class HostComponent {
  text = 'Look';
  small: boolean | null = null;
}

describe('FitTextDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let box: HTMLElement;

  // Fits straight away rather than waiting for the next animation frame.
  function fit(text: string): number {
    fixture.componentInstance.text = text;
    fixture.detectChanges();
    const directive = fixture.debugElement.children[0].injector.get(FitTextDirective);
    directive.fit();
    return parseFloat(getComputedStyle(box).fontSize);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [HostComponent, FitTextDirective] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    box = fixture.nativeElement.querySelector('#box');
  });

  it('keeps a label that fits at its normal size, and does not flag it', () => {
    expect(fit('Look')).toBe(16);
    expect(fixture.componentInstance.small).toBeFalse();
  });

  it('shrinks a label too long for its box until it fits, and flags it when that is too small to read', () => {
    const size = fit('Would like a drink / ಪಾನೀಯವನ್ನು ಬಯಸುವಿರಾ?');

    expect(size).toBeLessThan(16 * 0.6);
    expect(size).toBeGreaterThanOrEqual(FIT_TEXT_MIN_PX);
    const span = box.firstElementChild as HTMLElement;
    expect(span.offsetHeight).toBeLessThanOrEqual(box.clientHeight + 0.5);
    expect(fixture.componentInstance.small).toBeTrue();
  });

  it('grows back and clears the flag when the label is shortened', () => {
    fit('Would like a drink / ಪಾನೀಯವನ್ನು ಬಯಸುವಿರಾ?');

    expect(fit('Drink')).toBe(16);
    expect(fixture.componentInstance.small).toBeFalse();
  });
});
