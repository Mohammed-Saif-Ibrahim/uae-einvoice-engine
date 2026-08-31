import sys
from saxonche import PySaxonProcessor

def run(xslt_path, xml_path):
    with PySaxonProcessor(license=False) as proc:
        xslt_proc = proc.new_xslt30_processor()
        executable = xslt_proc.compile_stylesheet(stylesheet_file=xslt_path)
        result = executable.transform_to_string(source_file=xml_path)
        return result

if __name__ == "__main__":
    xslt_path, xml_path = sys.argv[1], sys.argv[2]
    out = run(xslt_path, xml_path)
    print(out)
