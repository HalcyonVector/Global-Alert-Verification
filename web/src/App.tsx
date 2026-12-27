import { Link } from '@astryxdesign/core/Link';
import { VStack } from '@astryxdesign/core/VStack';
import { Theme } from '@astryxdesign/core/theme';
import { Footer } from './Footer';
import type { Data } from './data';
import { Airports } from './parts/Airports';
import { Distances } from './parts/Distances';
import { Grove } from './parts/Grove';
import { Kites } from './parts/Kites';
import { Notes } from './parts/Notes';
import { Opening } from './parts/Opening';
import { Ordinary } from './parts/Ordinary';
import { Scroll } from './scene/Scroll';
import { ejiriTheme } from './themes/ejiri/ejiri.js';

const STOPS = [
  { id: 'top', label: 'The gust' },
  { id: 'distance', label: 'How far they flew' },
  { id: 'luck', label: 'Ordinary days' },
  { id: 'unwarned', label: 'Unwarned storms' },
  { id: 'airports', label: 'Airports' },
  { id: 'foresight', label: 'Foresight' },
  { id: 'method', label: 'Method' },
];

export function App({ data }: { data: Data }) {
  return (
    <Theme theme={ejiriTheme} mode="light">
      <VStack className="print">
        <Link href="#main" className="skip" color="primary">
          Skip to content
        </Link>
        <Scroll stops={STOPS} after={<Footer />}>
          <Opening data={data} />
          <Distances data={data} />
          <Ordinary data={data} />
          <Grove data={data} />
          <Airports data={data} />
          <Kites data={data} />
          <Notes data={data} />
        </Scroll>
      </VStack>
    </Theme>
  );
}
