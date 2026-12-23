// A "Print" button for pages with a print layout. It never prints itself (no-print);
// what else is left out of the printout is marked no-print on each page.
const PrintButton = ({ label = "Print" }: { label?: string }) => (
  <button type="button" className="portal-button portal-button--light no-print" onClick={() => window.print()}>
    {label}
  </button>
);

export default PrintButton;
