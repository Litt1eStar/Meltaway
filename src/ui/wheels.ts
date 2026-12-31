import { letters } from './lettering';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `<b>${letters(String(d))}</b>`).join('');

/** A number that rolls like an old counter. Every digit is a wheel, which turns when the one to its right passes 9. */
export class Wheels {
  private readonly digits: HTMLElement[] = [];
  private readonly lastTurn: number[] = [];
  constructor(private readonly box: HTMLElement) { box.classList.add('wheels'); }

  show(value: number): void {
    const many = String(Math.floor(value)).length;
    while (this.digits.length < many) {
      const wheel = document.createElement('span');
      wheel.innerHTML = `<span>${DIGITS}</span>`;
      this.box.prepend(wheel);
      this.digits.push(wheel.firstElementChild as HTMLElement);
      this.lastTurn.push(NaN);
    }
    while (this.digits.length > many) {
      this.digits.pop()!.parentElement!.remove();
      this.lastTurn.pop();
    }
    let turn = value % 10;
    for (let i = 0; i < many; i++) {
      if (i > 0) turn = (Math.floor(value / 10 ** i) % 10) + Math.max(0, turn - 9);
      if (turn !== this.lastTurn[i]) {
        this.lastTurn[i] = turn;
        this.digits[i].style.transform = `translateY(${(-turn / 11) * 100}%)`;
      }
    }
  }
}
