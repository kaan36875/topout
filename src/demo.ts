/** Demo files in public/demo; see "Third-party files" in the README. */
export const DEMO = {
  title: "Medical-Dental Clinic, structural model",
  source:
    "https://github.com/buildingsmart-community/Community-Sample-Test-Files",
  license: "https://creativecommons.org/licenses/by/4.0/",
};

const MODEL = "clinic-structural.ifc";
const PROGRESS = "clinic-structural-progress.csv";

async function fetchDemo(name: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`${import.meta.env.BASE_URL}demo/${name}`, {
    signal,
  });
  if (!response.ok) throw new Error("The demo file is not available.");
  return response.blob();
}

export async function fetchDemoModel(signal: AbortSignal): Promise<File> {
  let blob = await fetchDemo(`${MODEL}.gz`, signal);
  // Some servers unpack .gz files on the way, so look at the content.
  const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    const unpacked = blob.stream().pipeThrough(new DecompressionStream("gzip"));
    blob = await new Response(unpacked).blob();
  }
  return new File([blob], MODEL);
}

export async function fetchDemoProgress(): Promise<File> {
  return new File([await fetchDemo(PROGRESS)], PROGRESS);
}
