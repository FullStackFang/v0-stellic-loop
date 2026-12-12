// The Loopd Pay mark (public/demo/mockups-loopd-pay-mark.html, "Sticker"): Loopd's ticket with a heart on its stub,
// drawn with a fat line, tilted, the colour printed a little off, and a white die-cut edge that lifts it off whatever
// it sits on. Its colours are its own, so it looks the same on a yellow bar, a blue button and paper. Styled where
// it is used (.pay-mark in app/chip/chip.css).
const TICKET = 'M12.5 17.5 51 16.8c3 0 5.2 2.1 5.3 5l.1 3.7c-3.3.3-5.300 2.800-5.200 5.900.100 3 2.300 5.300 5.500 5.500l.100 4c0 3-2.200 5.300-5.200 5.400L13 46.900c-3 0-5.300-2.200-5.300-5.200l-.100-3.900c3.200-.300 5.400-2.700 5.300-5.800-.100-3-2.300-5.300-5.500-5.600l.100-3.700c.100-3 2.200-5.100 5-5.200Z';

export const PayMark = () => <svg className="pay-mark" viewBox="0 0 64 64" aria-hidden="true">
  <g transform="rotate(-11 32 32)">
    <path className="pm-edge" d={TICKET} />
    <path className="pm-fill" transform="translate(2.5 2.2)" d={TICKET} />
    <path className="pm-line" d={TICKET} />
    <path className="pm-line pm-thin" d="M40.5 22.5l.4 18.5" />
    <path className="pm-ink" d="M26 39.5c-6.200-4.200-8.300-7.600-6.300-10.300 1.600-2.100 4.700-1.600 6.200.800 1.500-2.500 4.600-3 6.200-.900 2 2.600 0 6.100-6.100 10.400Z" />
  </g>
</svg>;
