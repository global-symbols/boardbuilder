import {Component, EventEmitter, Input, Output} from '@angular/core';
import {Template} from '@data/models/template.model';
import {PageSize} from '@data/models/page-size.model';
import {Symbolset} from '@data/models/symbolset';

// The settings column of the print screens (board PDF and book PDF): the parent projects its heading
// ([panelHeader]) and its Print/Download buttons ([panelActions]), which stay at the bottom of the column.
@Component({
  selector: 'app-pdf-settings-panel',
  templateUrl: './pdf-settings-panel.component.html',
  styleUrls: ['./pdf-settings-panel.component.scss']
})
export class PdfSettingsPanelComponent {

  @Input() template: Template;
  @Input() pageSizes: PageSize[];
  @Input() symbolsetInfo: Array<{symbolset: Symbolset, count: number}> = [];
  // Reset is always shown, so the buttons don't move; it is only enabled once a setting has changed.
  @Input() canReset = false;
  // Settings changed since the preview was made, for screens that wait for Apply (the whole-book print).
  @Input() pendingChanges = false;

  // The template has already been changed in place.
  @Output() readonly settingChanged = new EventEmitter<void>();
  @Output() readonly resetSettings = new EventEmitter<void>();
  @Output() readonly applyChanges = new EventEmitter<void>();

  readonly fontSizes = Array.from(Array(108).keys());
  // 0, 5, 10, 15 ... 50
  readonly cellSpacingValues = Array.from(Array(51).keys()).filter(v => v % 5 === 0);
  readonly borderWidths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  changed(): void {
    this.settingChanged.emit();
  }
}
