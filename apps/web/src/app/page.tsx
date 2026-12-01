import { redirect } from 'next/navigation';

// The public customer website will live here. For now the web app is the operations console.
export default function Home() {
  redirect('/admin');
}
