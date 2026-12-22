import { LoginForm } from '@/components/auth/LoginForm';
import { ImageMoveBanner } from '@/components/ui/ImageMoveBanner';

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Images published under the old name: where the next versions are (shared/image-move.ts). */}
      <ImageMoveBanner />
      <div className="flex-1 flex items-center justify-center p-4">
        <LoginForm />
      </div>
    </div>
  );
}
