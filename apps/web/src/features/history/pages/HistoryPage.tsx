import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RECOMMEND_PATH } from '@/features/recommend/navigation';
import { Garment } from '@/garments/Garment';
import { AskedRow } from '../components/AskedRow';
import { HistoryList } from '../components/HistoryList';
import { WornRow } from '../components/WornRow';
import { useAsked, useWorn } from '../hooks/use-history';

const TABS = [
  { value: 'asked', label: 'Asked' },
  { value: 'worn', label: 'Worn' },
] as const;

export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'worn' ? 'worn' : 'asked';
  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="display text-6xl sm:text-7xl">History</h1>
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(value === 'worn' ? { tab: 'worn' } : {}, { replace: true })
        }
        className="gap-5"
      >
        <TabsList
          aria-label="What to show"
          className="justify-start gap-2 bg-transparent p-0 group-data-horizontal/tabs:h-auto"
        >
          {TABS.map(({ value, label }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-11 flex-none rounded-full border-border px-5 pt-1 text-base text-foreground hover:bg-muted data-active:border-primary data-active:bg-primary data-active:text-primary-foreground group-data-[variant=default]/tabs-list:data-active:shadow-none dark:text-foreground dark:data-active:border-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="asked" className="text-base">
          <Asked />
        </TabsContent>
        <TabsContent value="worn" className="text-base">
          <Worn />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Asked() {
  const query = useAsked();
  return (
    <HistoryList
      query={query}
      label="What you asked, latest first"
      empty={
        <Nothing
          title="Nothing asked yet"
          text="Say where you are going, and it will be kept here."
        >
          <Garment name="tee" color="#c9dc57" trim="#14693f" className="h-28 -rotate-6" />
          <Garment name="jeans" color="#3c5f9e" trim="#f08a3c" className="h-36" />
        </Nothing>
      }
    >
      {(recommendation) => <AskedRow recommendation={recommendation} />}
    </HistoryList>
  );
}

function Worn() {
  const query = useWorn();
  return (
    <HistoryList
      query={query}
      label="What you wore, latest day first"
      empty={
        <Nothing
          title="Nothing worn yet"
          text="Press “I’ll wear this” on an outfit, and WearCircle remembers the day."
        >
          <Garment name="kurta" color="#d6186c" trim="#ffd35c" className="h-36 -rotate-3" />
          <Garment name="juttis" color="#7c1030" trim="#eab84f" className="h-16 rotate-6" />
        </Nothing>
      }
    >
      {(log) => <WornRow log={log} />}
    </HistoryList>
  );
}

type NothingProps = { title: string; text: string; children: ReactNode };

function Nothing({ title, text, children }: NothingProps) {
  return (
    <div className="grid justify-items-center gap-5 py-8 text-center">
      <div aria-hidden className="flex items-end gap-3">
        {children}
      </div>
      <div className="max-w-md space-y-2">
        <h2 className="display text-4xl">{title}</h2>
        <p className="text-lg text-muted-foreground">{text}</p>
      </div>
      <Button asChild size="lg" className="h-12 rounded-full px-6 text-lg">
        <Link to={RECOMMEND_PATH} viewTransition>
          Get an outfit
        </Link>
      </Button>
    </div>
  );
}
