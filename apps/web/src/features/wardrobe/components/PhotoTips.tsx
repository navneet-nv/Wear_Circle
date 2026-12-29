import { Focus, Shirt, Sun, Wallpaper } from 'lucide-react';

const TIPS = [
  { icon: Wallpaper, title: 'Plain background', text: 'A bed sheet or a bare wall is fine.' },
  { icon: Sun, title: 'Good light', text: 'Near a window, without flash.' },
  { icon: Focus, title: 'One item per photo', text: 'A set you wear together counts as one.' },
  { icon: Shirt, title: 'Flat or on a hanger', text: 'So the whole piece can be seen.' },
];

export function PhotoTips() {
  return (
    <div>
      <h2 className="font-bold">Photos that work well</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {TIPS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <span>
              <span className="block leading-snug font-semibold">{title}</span>
              <span className="text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
