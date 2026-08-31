from lxml import etree

NS = {
    "cbc": "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
}

# Verbatim XPath 'test' expression as published by OpenPeppol at:
# https://docs.peppol.eu/poac/ae/upcoming/pint-ae-sb/trn-invoice/rule/ibr-cl-01/
# (PINT AE Self-Billing version 1.0.4, rule content dated 2026-06-03)
IBR_CL_01_TEST = (
    "(self::cbc:InvoiceTypeCode and "
    "((not(contains(normalize-space(.), ' ')) and "
    "contains(' 389 480 ', concat(' ', normalize-space(.), ' '))))) "
    "or "
    "(self::cbc:CreditNoteTypeCode and "
    "((not(contains(normalize-space(.), ' ')) and "
    "contains(' 261 81 ', concat(' ', normalize-space(.), ' ')))))"
)

def check(xml_path, element_local_name):
    tree = etree.parse(xml_path)
    root = tree.getroot()
    els = root.findall(f".//cbc:{element_local_name}", NS)
    assert len(els) == 1, f"expected exactly one {element_local_name}, found {len(els)}"
    el = els[0]
    # Evaluate the exact official XPath 'test' expression with context node = el
    result = el.xpath(f"boolean({IBR_CL_01_TEST})", namespaces=NS)
    return el.text, result

import os
HERE = os.path.dirname(os.path.abspath(__file__))

for path, tag in [
    (os.path.join(HERE, "selfbilling-invoice-389.xml"), "InvoiceTypeCode"),
    (os.path.join(HERE, "selfbilling-creditnote-261.xml"), "CreditNoteTypeCode"),
]:
    value, passed = check(path, tag)
    verdict = "PASS (ibr-cl-01 satisfied)" if passed else "FAIL (ibr-cl-01 violated)"
    print(f"{path}: <{tag}>{value}</{tag}> -> {verdict}")
