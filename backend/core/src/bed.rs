pub fn bed_code(homozygous: bool) -> u8 {
    if homozygous { 0b00 } else { 0b10 }
}
