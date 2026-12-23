import { notFound } from 'next/navigation';

// Unknown addresses keep the sidebar and show the panel's own "does not exist" page.
export default function Missing() {
  notFound();
}
