/**
 * One Euro filter: smooths heavily when the value is nearly still, which hides
 * jitter, and lightly when it moves fast, which avoids lag.
 * https://gery.casiez.net/1euro/
 */
export class OneEuroFilter {
  private value: number | undefined
  private speed = 0

  constructor(
    private readonly minCutoff: number,
    private readonly beta: number,
  ) {}

  update(next: number, seconds: number): number {
    if (this.value === undefined || seconds <= 0) {
      this.value ??= next
      return this.value
    }
    const speed = (next - this.value) / seconds
    this.speed += blend(1, seconds) * (speed - this.speed)
    const cutoff = this.minCutoff + this.beta * Math.abs(this.speed)
    this.value += blend(cutoff, seconds) * (next - this.value)
    return this.value
  }

  reset() {
    this.value = undefined
    this.speed = 0
  }
}

function blend(cutoffHz: number, seconds: number) {
  const step = 2 * Math.PI * cutoffHz * seconds
  return step / (step + 1)
}
