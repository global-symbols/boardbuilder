import {Component, Input} from '@angular/core';
import {SmallLabelReport} from '@data/interfaces/small-label-report.interface';

// Beside a PDF preview: the labels that had to shrink below the readable size to fit their cell. It only
// warns; the PDF can still be printed and downloaded.
@Component({
  selector: 'app-small-labels-notice',
  templateUrl: './small-labels-notice.component.html',
  styleUrls: ['./small-labels-notice.component.scss']
})
export class SmallLabelsNoticeComponent {
  @Input() report: SmallLabelReport | null;
  // Name the page each label is on (books, and pages printed with their back page).
  @Input() showPages = false;

  get hiddenCount(): number {
    return this.report ? Math.max(this.report.count - this.report.labels.length, 0) : 0;
  }
}
