import { router } from "expo-router";
import { useApp } from "../../state/app";
import { pickOf } from "../../lib/taste";
import {
  Button,
  Copy,
  Eyebrow,
  Heading,
  Icon,
  Panel,
  Screen,
  s,
} from "../../components/ui";
export default function YouScreen() {
  const { areas, query, outing, taste, storageError, tasteError } = useApp();
  const likes = (areas?.filters.interests ?? []).filter(
    (i) => pickOf(taste, i.id) === "like",
  );
  return (
    <Screen>
      <Heading>You</Heading>
      {(tasteError || storageError) && (
        <Copy accessibilityRole="alert">{tasteError || storageError}</Copy>
      )}
      {outing && (
        <Button
          label="Your current outing"
          onPress={() => router.push("/outing")}
        />
      )}
      <Panel>
        <Icon name="map-pin" />
        <Eyebrow>Your area</Eyebrow>
        <Copy style={{ fontSize: 20, lineHeight: 26, fontWeight: "600" }}>
          {areas?.areas.find((a) => a.id === query?.areaId)?.name ||
            "Choose an area"}
        </Copy>
        <Button
          label="Change area"
          secondary
          onPress={() => router.push("/areas")}
        />
      </Panel>
      <Panel>
        <Icon name="heart" />
        <Eyebrow>What you like</Eyebrow>
        <Copy>
          {likes.length
            ? likes.map((i) => i.label).join(", ")
            : "Tell us what you like doing, and it comes first."}
        </Copy>
        <Button
          label="Your interests"
          secondary
          onPress={() => router.push("/interests")}
        />
      </Panel>
      <Button
        label="Time, budget & mood"
        secondary
        icon="sliders"
        onPress={() => router.push("/filters")}
      />
      <Panel>
        <Icon name="shield" />
        <Copy style={{ fontWeight: "700" }}>On this device</Copy>
        <Copy>
          No account needed. Saved places and your interests are saved on this
          device. OutRN stores your interests and dismissals with search results.
          This device keeps recent Now card IDs in memory only. Repeat searches
          send those IDs for variety. OutRN records nearby results and novelty
          scores, which can indicate which cards you saw. Location
          is optional and used for foreground searches. You can choose an area
          instead. If you use it, searches send it rounded to about 100 m, and
          OutRN stores it with your search results like your interests. Exact
          coordinates never leave this device. Photos load from Wikimedia and
          New York State’s map server, which see this device’s IP address and
          the places shown.
        </Copy>
        <Copy>
          An outing’s map loads from OpenStreetMap, which sees this device’s IP
          address and the map area around your start and the place.
        </Copy>
        <Copy>
          A live Apple Maps or Google Maps listing loads from that company when
          you open one. It sees this device’s IP address and the place.
        </Copy>
      </Panel>
      <Copy style={[s.muted, { fontSize: 13 }]}>
        Account sync and community reports are coming later. For now, check a
        place’s website or call ahead if something looks uncertain.
      </Copy>
    </Screen>
  );
}
