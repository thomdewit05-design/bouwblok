import type { Viewport } from '../Viewport';
import { t } from '../../i18n';

/**
 * Basis voor elk gereedschap. De viewport stuurt muis, toetsen en getypte
 * maten door naar het actieve gereedschap.
 */
export abstract class Tool {
  cursor = 'crosshair';

  constructor(protected vp: Viewport) {}

  protected get store() {
    return this.vp.store;
  }

  /** Tekst voor de hulpregel onderin. */
  abstract hint(): string;

  /** Tekst naast het maatvak. */
  measureLabel(): string {
    return t('Maat');
  }

  onMove(_e: PointerEvent): void {}

  /** Geeft true als hiermee een actie begint die ook door slepen + loslaten klaar kan zijn. */
  onDown(_e: PointerEvent): boolean {
    return false;
  }

  /** Muis losgelaten (alleen als onDown true gaf). moved = er is gesleept. */
  onUp(_moved: boolean): void {}

  applyMeasure(_raw: string): void {
    this.vp.flash(t('Dit gereedschap gebruikt geen maat.'));
  }

  /** Breekt een lopende actie af. Geeft true als er iets af te breken was. */
  cancel(): boolean {
    return false;
  }

  onKey(_e: KeyboardEvent): boolean {
    return false;
  }
}
