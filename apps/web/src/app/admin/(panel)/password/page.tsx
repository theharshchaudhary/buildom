import { redirect } from 'next/navigation';

// The password form moved into My profile.
export default function PasswordPage() {
  redirect('/admin/profile');
}
