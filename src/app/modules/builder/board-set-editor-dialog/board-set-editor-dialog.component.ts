import {Component, EventEmitter, Inject, Input, OnInit, Output} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {BoardSet} from '@data/models/boardset.model';
import { FormControl, Validators } from '@angular/forms';

export interface BoardsetEditorDialogData {
  boardSet: BoardSet;
}

// Closing with this asks the builder to save the properties, then open the book's Change layout dialog.
export const CHANGE_BOOK_LAYOUT = 'change-book-layout';

@Component({
  selector: 'app-boardset-editor-dialog',
  templateUrl: './board-set-editor-dialog.component.html',
  styleUrls: ['./board-set-editor-dialog.component.scss']
})
export class BoardSetEditorDialogComponent implements OnInit {

  @Input() boardSet: BoardSet;
  @Output() boardSetChange = new EventEmitter<BoardSet>();

  possibleTags = ["ADL", "MEDICAL", "LEISURE", "EMOTIONS", "SOCIAL", "FOOD", "CARE", "EDUCATION", "WORK", "HOSPITAL", "SMALLTALK", "4x3", "3X4", "5X6", "6X11", "5X9", "4X7"];
  urlControl = new FormControl(this.data.boardSet.author_url, [Validators.pattern("(https?):\\/\\/(www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b([-a-zA-Z0-9()@:%_\\+.~#?&//=]*)")]);
  languages = JSON.parse('[{"code":"ab","en":"Abkhazian","de":"Abchasisch"},{"code":"aa","en":"Afar","de":"Afar"},{"code":"af","en":"Afrikaans","de":"Afrikaans"},{"code":"ak","en":"Akan","de":"Akan"},{"code":"sq","en":"Albanian","de":"Albanisch"},{"code":"am","en":"Amharic","de":"Amharisch"},{"code":"ar","en":"Arabic","de":"Arabisch"},{"code":"an","en":"Aragonese","de":"Aragonesisch"},{"code":"hy","en":"Armenian","de":"Armenisch"},{"code":"as","en":"Assamese","de":"Assamesisch"},{"code":"av","en":"Avaric","de":"Avarisch"},{"code":"ae","en":"Avestan","de":"Avestisch"},{"code":"ay","en":"Aymara","de":"Aymara"},{"code":"az","en":"Azerbaijani","de":"Aserbaidschanisch"},{"code":"bm","en":"Bambara","de":"Bambara"},{"code":"ba","en":"Bashkir","de":"Baschkirisch"},{"code":"eu","en":"Basque","de":"Baskisch"},{"code":"be","en":"Belarusian","de":"Weißrussisch"},{"code":"bn","en":"Bengali","de":"Bengalisch"},{"code":"bh","en":"Bihari languages","de":"Bihari"},{"code":"bi","en":"Bislama","de":"Bislama"},{"code":"bs","en":"Bosnian","de":"Bosnisch"},{"code":"br","en":"Breton","de":"Bretonisch"},{"code":"bg","en":"Bulgarian","de":"Bulgarisch"},{"code":"my","en":"Burmese","de":"Birmanisch"},{"code":"ca","en":"Catalan","de":"Katalanisch"},{"code":"km","en":"Central Khmer","de":"Khmer"},{"code":"ch","en":"Chamorro","de":"Chamorro"},{"code":"ce","en":"Chechen","de":"Tschetschenisch"},{"code":"ny","en":"Chichewa","de":"Chichewa"},{"code":"zh","en":"Chinese","de":"Chinesisch"},{"code":"cu","en":"Church Slavic","de":"Kirchenslawisch"},{"code":"cv","en":"Chuvash","de":"Tschuwaschisch"},{"code":"kw","en":"Cornish","de":"Kornisch"},{"code":"co","en":"Corsican","de":"Korsisch"},{"code":"cr","en":"Cree","de":"Cree"},{"code":"hr","en":"Croatian","de":"Kroatisch"},{"code":"cs","en":"Czech","de":"Tschechisch"},{"code":"da","en":"Danish","de":"Dänisch"},{"code":"dv","en":"Divehi","de":"Dhivehi"},{"code":"nl","en":"Dutch","de":"Niederländisch"},{"code":"dz","en":"Dzongkha","de":"Dzongkha"},{"code":"en","en":"English","de":"Englisch"},{"code":"eo","en":"Esperanto","de":"Esperanto"},{"code":"et","en":"Estonian","de":"Estnisch"},{"code":"ee","en":"Ewe","de":"Ewe"},{"code":"fo","en":"Faroese","de":"Färöisch"},{"code":"fj","en":"Fijian","de":"Fidschi"},{"code":"fi","en":"Finnish","de":"Finnisch"},{"code":"fr","en":"French","de":"Französisch"},{"code":"ff","en":"Fulah","de":"Fulfulde"},{"code":"gl","en":"Galician","de":"Galicisch"},{"code":"lg","en":"Ganda","de":"Luganda"},{"code":"ka","en":"Georgian","de":"Georgisch"},{"code":"de","en":"German","de":"Deutsch"},{"code":"el","en":"Greek","de":"Griechisch"},{"code":"gn","en":"Guarani","de":"Guaraní"},{"code":"gu","en":"Gujarati","de":"Gujarati"},{"code":"ht","en":"Haitian","de":"Haitianisch"},{"code":"ha","en":"Hausa","de":"Hausa"},{"code":"he","en":"Hebrew","de":"Hebräisch"},{"code":"hz","en":"Herero","de":"Otjiherero"},{"code":"hi","en":"Hindi","de":"Hindi"},{"code":"ho","en":"Hiri Motu","de":"Hiri Motu"},{"code":"hu","en":"Hungarian","de":"Ungarisch"},{"code":"is","en":"Icelandic","de":"Isländisch"},{"code":"io","en":"Ido","de":"Ido"},{"code":"ig","en":"Igbo","de":"Igbo"},{"code":"id","en":"Indonesian","de":"Indonesisch"},{"code":"ia","en":"Interlingua","de":"Interlingua"},{"code":"ie","en":"Interlingue","de":"Interlingue"},{"code":"iu","en":"Inuktitut","de":"Inuktitut"},{"code":"ik","en":"Inupiaq","de":"Inupiaq"},{"code":"ga","en":"Irish","de":"Irisch"},{"code":"it","en":"Italian","de":"Italienisch"},{"code":"ja","en":"Japanese","de":"Japanisch"},{"code":"jv","en":"Javanese","de":"Javanisch"},{"code":"kl","en":"Kalaallisut","de":"Grönländisch"},{"code":"kn","en":"Kannada","de":"Kannada"},{"code":"kr","en":"Kanuri","de":"Kanuri"},{"code":"ks","en":"Kashmiri","de":"Kashmiri"},{"code":"kk","en":"Kazakh","de":"Kasachisch"},{"code":"ki","en":"Kikuyu","de":"Kikuyu"},{"code":"rw","en":"Kinyarwanda","de":"Kinyarwanda"},{"code":"ky","en":"Kirghiz","de":"Kirgisisch"},{"code":"kv","en":"Komi","de":"Komi"},{"code":"kg","en":"Kongo","de":"Kikongo"},{"code":"ko","en":"Korean","de":"Koreanisch"},{"code":"kj","en":"Kuanyama","de":"oshiKwanyama"},{"code":"ku","en":"Kurdish","de":"Kurdisch"},{"code":"lo","en":"Lao","de":"Laotisch"},{"code":"la","en":"Latin","de":"Latein"},{"code":"lv","en":"Latvian","de":"Lettisch"},{"code":"li","en":"Limburgan","de":"Limburgisch"},{"code":"ln","en":"Lingala","de":"Lingála"},{"code":"lt","en":"Lithuanian","de":"Litauisch"},{"code":"lu","en":"Luba-Katanga","de":"Kiluba"},{"code":"lb","en":"Luxembourgish","de":"Luxemburgisch"},{"code":"mk","en":"Macedonian","de":"Mazedonisch"},{"code":"mg","en":"Malagasy","de":"Malagasy, Malagassi"},{"code":"ms","en":"Malay","de":"Malaiisch"},{"code":"ml","en":"Malayalam","de":"Malayalam"},{"code":"mt","en":"Maltese","de":"Maltesisch"},{"code":"gv","en":"Manx","de":"Manx"},{"code":"mi","en":"Maori","de":"Maori"},{"code":"mr","en":"Marathi","de":"Marathi"},{"code":"mh","en":"Marshallese","de":"Marshallesisch"},{"code":"mn","en":"Mongolian","de":"Mongolisch"},{"code":"na","en":"Nauru","de":"Nauruisch"},{"code":"nv","en":"Navajo","de":"Navajo"},{"code":"ng","en":"Ndonga","de":"Ndonga"},{"code":"ne","en":"Nepali","de":"Nepali"},{"code":"nd","en":"North Ndebele","de":"Nord-Ndebele"},{"code":"se","en":"Northern Sami","de":"Nordsamisch"},{"code":"no","en":"Norwegian","de":"Norwegisch"},{"code":"nb","en":"Norwegian Bokmål","de":"Bokmål"},{"code":"nn","en":"Norwegian Nynorsk","de":"Nynorsk"},{"code":"oc","en":"Occitan","de":"Okzitanisch"},{"code":"oj","en":"Ojibwa","de":"Ojibwe"},{"code":"or","en":"Oriya","de":"Oriya"},{"code":"om","en":"Oromo","de":"Oromo"},{"code":"os","en":"Ossetian","de":"Ossetisch"},{"code":"pi","en":"Pali","de":"Pali"},{"code":"pa","en":"Panjabi","de":"Panjabi"},{"code":"ps","en":"Pashto","de":"Paschtunisch"},{"code":"fa","en":"Persian","de":"Persisch"},{"code":"pl","en":"Polish","de":"Polnisch"},{"code":"pt","en":"Portuguese","de":"Portugiesisch"},{"code":"qu","en":"Quechua","de":"Quechua"},{"code":"ro","en":"Romanian","de":"Rumänisch"},{"code":"rm","en":"Romansh","de":"Romanisch"},{"code":"rn","en":"Rundi","de":"Kirundi"},{"code":"ru","en":"Russian","de":"Russisch"},{"code":"sm","en":"Samoan","de":"Samoanisch"},{"code":"sg","en":"Sango","de":"Sango"},{"code":"sa","en":"Sanskrit","de":"Sanskrit"},{"code":"sc","en":"Sardinian","de":"Sardisch"},{"code":"gd","en":"Scottish Gaelic","de":"Schottisch-gälisch"},{"code":"sr","en":"Serbian","de":"Serbisch"},{"code":"sn","en":"Shona","de":"Shona"},{"code":"ii","en":"Sichuan Yi","de":"Yi"},{"code":"sd","en":"Sindhi","de":"Sindhi"},{"code":"si","en":"Sinhala, Sinhalese","de":"Singhalesisch"},{"code":"sk","en":"Slovak","de":"Slowakisch"},{"code":"sl","en":"Slovenian","de":"Slowenisch"},{"code":"so","en":"Somali","de":"Somali"},{"code":"nr","en":"South Ndebele","de":"Süd-Ndebele"},{"code":"st","en":"Southern Sotho","de":"Sesotho"},{"code":"es","en":"Spanish","de":"Spanisch"},{"code":"su","en":"Sundanese","de":"Sundanesisch"},{"code":"sw","en":"Swahili","de":"Swahili"},{"code":"ss","en":"Swati","de":"Siswati"},{"code":"sv","en":"Swedish","de":"Schwedisch"},{"code":"tl","en":"Tagalog","de":"Tagalog"},{"code":"ty","en":"Tahitian","de":"Tahitianisch"},{"code":"tg","en":"Tajik","de":"Tadschikisch"},{"code":"ta","en":"Tamil","de":"Tamil"},{"code":"tt","en":"Tatar","de":"Tatarisch"},{"code":"te","en":"Telugu","de":"Telugu"},{"code":"th","en":"Thai","de":"Thai"},{"code":"bo","en":"Tibetan","de":"Tibetisch"},{"code":"ti","en":"Tigrinya","de":"Tigrinya"},{"code":"to","en":"Tonga","de":"Tongaisch"},{"code":"ts","en":"Tsonga","de":"Xitsonga"},{"code":"tn","en":"Tswana","de":"Setswana"},{"code":"tr","en":"Turkish","de":"Türkisch"},{"code":"tk","en":"Turkmen","de":"Turkmenisch"},{"code":"tw","en":"Twi","de":"Twi"},{"code":"ug","en":"Uighur","de":"Uigurisch"},{"code":"uk","en":"Ukrainian","de":"Ukrainisch"},{"code":"ur","en":"Urdu","de":"Urdu"},{"code":"uz","en":"Uzbek","de":"Usbekisch"},{"code":"val","en":"Valencian","de":"Valencianisch"},{"code":"ve","en":"Venda","de":"Tshivenda"},{"code":"vi","en":"Vietnamese","de":"Vietnamesisch"},{"code":"vo","en":"Volapük","de":"Volapük"},{"code":"wa","en":"Walloon","de":"Wallonisch"},{"code":"cy","en":"Welsh","de":"Walisisch"},{"code":"fy","en":"Western Frisian","de":"Westfriesisch"},{"code":"wo","en":"Wolof","de":"Wolof"},{"code":"xh","en":"Xhosa","de":"isiXhosa"},{"code":"yi","en":"Yiddish","de":"Jiddisch"},{"code":"yo","en":"Yoruba","de":"Yoruba"},{"code":"za","en":"Zhuang","de":"Zhuang"},{"code":"zu","en":"Zulu","de":"isiZulu"}]')

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: BoardsetEditorDialogData,
    private dialogRef: MatDialogRef<BoardSetEditorDialogComponent>
  ) { }

  // Books: 12 cells (3 × 4) or 36 cells (6 × 6).
  get bookLayoutName(): string {
    const book = this.data.boardSet;
    return $localize`:book layout name|A book layout, e.g. 12 cells (3 × 4):${book.book_columns * book.book_rows}:count: cells (${book.book_columns}:columns: × ${book.book_rows}:rows:)`;
  }

  // The other layout: "Change to 36 cells".
  get changeLayoutLabel(): string {
    const cells = this.data.boardSet.book_columns === 3 ? 36 : 12;
    return $localize`:change to cells|Button that changes the book layout, e.g. Change to 12 cells:Change to ${cells}:count: cells`;
  }

  changeLayout(): void {
    this.dialogRef.close(CHANGE_BOOK_LAYOUT);
  }

  ngOnInit(): void {
    this.urlControl.valueChanges.subscribe(value => {
      this.data.boardSet.author_url = value;
    });
  }

  addTagFn(name) {
    return name.toLocaleUpperCase();
  }
}
