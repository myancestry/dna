use free_dna_core::{
    analysis::{Analysis, RohConfig},
    import::prepare_text,
    model::Dataset,
    plink,
};
use wasm_bindgen::prelude::*;

#[derive(serde::Serialize)]
struct BrowserReport<'a> {
    #[serde(flatten)]
    analysis: Analysis,
    engine_revision: &'a str,
    engine_version: &'a str,
    upstream_revision: &'a str,
    roh_maf_min: u8,
}

fn js(err: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&err.to_string())
}

#[wasm_bindgen]
pub struct Prepared {
    dataset: Dataset,
    config: RohConfig,
    bed: Vec<u8>,
    bim: String,
}

#[wasm_bindgen]
impl Prepared {
    pub fn bed(&self) -> Vec<u8> {
        self.bed.clone()
    }

    pub fn bim(&self) -> String {
        self.bim.clone()
    }

    pub fn fam(&self) -> String {
        plink::FAM.into()
    }

    pub fn arguments(&self) -> Result<String, JsValue> {
        serde_json::to_string(&plink::args(&self.config)).map_err(js)
    }

    pub fn finish(
        &self,
        hom: &str,
        engine_revision: &str,
        engine_version: &str,
        upstream_revision: &str,
    ) -> Result<String, JsValue> {
        let analysis = plink::report(&self.dataset, &self.config, hom).map_err(js)?;

        serde_json::to_string(&BrowserReport {
            analysis,
            engine_revision,
            engine_version,
            upstream_revision,
            roh_maf_min: 0,
        })
        .map_err(js)
    }
}

#[wasm_bindgen]
pub fn prepare(bytes: Vec<u8>, filename: &str, assembly: &str) -> Result<Prepared, JsValue> {
    let dataset = prepare_text(bytes, filename, assembly.parse().map_err(js)?).map_err(js)?;
    let (bed, bim) = plink::bed_bim(&dataset);

    Ok(Prepared { dataset, config: RohConfig::default(), bed, bim })
}
