import type { ReactNode } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export const REPOSITORY = 'https://github.com/HalcyonVector/Global-Alert-Verification';

export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} target="_blank" rel="noreferrer" hasUnderline color="primary" type="inherit">
    {children}
  </Link>
);
const Line = ({ children }: { children: ReactNode }) => (
  <Text as="p" display="block" size="sm" color="secondary">
    {children}
  </Text>
);

export function Footer() {
  return (
    <VStack as="footer" className="footer">
      <VStack>
        <VStack className="footer-columns">
          <VStack className="footer-part">
            <Heading level={2} className="footer-title">
              About
            </Heading>
            <Line>
              Official wind warnings from Norway, the United States and Canada, checked against the
              wind that airports inside the warned area recorded.
            </Line>
            <Line>
              A student project, not a warning service. Always follow your national weather service.
            </Line>
            <Line>
              <Out href={REPOSITORY}>Source code</Out>
            </Line>
          </VStack>
          <VStack className="footer-part">
            <Heading level={2} className="footer-title">
              Data
            </Heading>
            <Line>
              <Out href="https://api.met.no/weatherapi/metalerts/2.0/documentation">
                MET Norway MetAlerts
              </Out>
              : Norwegian warnings since 2019, CC BY 4.0
            </Line>
            <Line>
              <Out href="https://mesonet.agron.iastate.edu/request/gis/watchwarn.phtml">
                Iowa Environmental Mesonet
              </Out>
              : US warnings and their texts
            </Line>
            <Line>
              <Out href="https://mesonet.agron.iastate.edu/request/download.phtml">
                Mesonet airport archive
              </Out>
              : wind reports for all three countries
            </Line>
            <Line>
              <Out href="https://dd.weather.gc.ca/">
                Environment and Climate Change Canada Datamart
              </Out>
              : Canadian warnings
            </Line>
            <Line>
              <Out href="https://www.naturalearthdata.com/">Natural Earth</Out> and{' '}
              <Out href="https://github.com/topojson/us-atlas">US Atlas</Out>: map outlines
            </Line>
          </VStack>
          <VStack className="footer-part">
            <Heading level={2} className="footer-title">
              References
            </Heading>
            <Line>
              <Out href="https://docs.oasis-open.org/emergency/cap/v1.2/CAP-v1.2.html">
                Common Alerting Protocol 1.2
              </Out>
              : the format of the warnings
            </Line>
            <Line>
              <Out href="https://www.weather.gov/media/directives/010_pdfs/pd01005015curr.pdf">
                NWS Instruction 10-515
              </Out>
              : US wind products
            </Line>
            <Line>
              <Out href="https://www.met.no/vaer-og-klima/ekstremvaervarsler-og-andre-farevarsler/vaerfenomener-som-kan-gi-farevarsel-fra-met/vind-over-land">
                MET Norway on wind over land
              </Out>
              : Norwegian guide levels
            </Line>
            <Line>
              <Out href="https://www.canada.ca/en/environment-climate-change/services/types-weather-forecasts-use/public/criteria-alerts.html">
                Canada’s weather impact guides
              </Out>
              : what replaced its thresholds
            </Line>
            <Line>
              <Out href="https://www.cawcr.gov.au/projects/verification/">
                Forecast verification methods
              </Out>
              : scores and their limits
            </Line>
          </VStack>
        </VStack>
        <VStack className="footer-bar">
          <Text size="sm">
            Built by{' '}
            <Text size="sm" weight="bold">
              Sagnik
            </Text>
          </Text>
          <Text size="sm">
            GitHub: <Out href="https://github.com/HalcyonVector">@HalcyonVector</Out>
          </Text>
          <Text size="sm">
            <Out href={REPOSITORY}>Repository</Out>
          </Text>
          <Text size="sm">
            <Out href={`${REPOSITORY}/blob/main/LICENSE`}>MIT License</Out>
          </Text>
        </VStack>
      </VStack>
    </VStack>
  );
}
